package com.stocktrainer.app;

import android.content.res.AssetManager;
import com.getcapacitor.Bridge;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "StockTrainerUpdate")
public class StockTrainerUpdatePlugin extends Plugin {

    // LiveUpdate activates directories in this location and owns rollback/readiness.
    private static final String BUNDLES_DIRECTORY = "_capacitor_live_update_bundles";
    private static final String STAGING_DIRECTORY = ".stock-trainer-web-updates";
    private static final int MAX_MANIFEST_BYTES = 1024 * 1024;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloadInProgress = new AtomicBoolean(false);

    @PluginMethod
    public void fetchManifest(PluginCall call) {
        String url = call.getString("url");
        if (url == null) {
            call.reject("url must be provided.");
            return;
        }
        executor.execute(() -> {
            try {
                JSObject response = new JSObject();
                response.put("manifest", new JSONObject(readUrl(url)));
                call.resolve(response);
            } catch (Exception exception) {
                String message = exception.getMessage();
                call.reject(message == null ? "Fetching the update manifest failed." : message, exception);
            }
        });
    }

    @PluginMethod
    public void download(PluginCall call) {
        String baseUrl = call.getString("baseUrl");
        JSObject manifest = call.getObject("manifest");
        if (baseUrl == null || manifest == null) {
            call.reject("baseUrl and manifest must be provided.");
            return;
        }
        if (!downloadInProgress.compareAndSet(false, true)) {
            call.reject("An update is already being downloaded.");
            return;
        }

        executor.execute(() -> {
            try {
                DownloadResult result = installBundle(baseUrl, new JSONObject(manifest.toString()));
                JSObject response = new JSObject();
                response.put("bundleId", result.bundleId);
                response.put("downloadedBytes", result.downloadedBytes);
                response.put("downloadedFiles", result.downloadedFiles);
                response.put("upToDate", result.upToDate);
                call.resolve(response);
            } catch (Exception exception) {
                String message = exception.getMessage();
                call.reject(message == null ? "Delta update failed." : message, exception);
            } finally {
                downloadInProgress.set(false);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    private DownloadResult installBundle(String baseUrl, JSONObject remoteManifest) throws Exception {
        String bundleId = remoteManifest.getString("webVersion");
        if (!bundleId.matches("[A-Za-z0-9][A-Za-z0-9._-]*") || bundleId.equals("public")) {
            throw new Exception("Invalid webVersion.");
        }

        String currentPath = bridge.getServerBasePath();
        JSONObject currentManifest = loadCurrentManifest(currentPath);
        if (currentManifest != null && bundleId.equals(currentManifest.optString("webVersion"))) {
            return new DownloadResult(bundleId, 0, 0, true);
        }

        List<Asset> remoteAssets = parseAssets(remoteManifest.getJSONArray("assets"));
        Map<String, Asset> currentAssets = parseCurrentAssets(currentManifest);
        File bundlesDirectory = new File(getContext().getFilesDir(), BUNDLES_DIRECTORY);
        File bundleDirectory = new File(bundlesDirectory, bundleId);
        boolean isCurrentBundle = !Bridge.DEFAULT_WEB_ASSET_DIR.equals(currentPath)
            && bundleDirectory.getCanonicalPath().equals(new File(currentPath).getCanonicalPath());

        if (bundleDirectory.isDirectory()) {
            try {
                verifyBundle(bundleDirectory, remoteAssets);
                return new DownloadResult(bundleId, 0, 0, isCurrentBundle);
            } catch (Exception exception) {
                if (isCurrentBundle) {
                    throw new Exception("The current web bundle is damaged.", exception);
                }
                deleteRecursively(bundleDirectory);
            }
        }

        File stagingParent = new File(getContext().getFilesDir(), STAGING_DIRECTORY);
        File stagingDirectory = new File(stagingParent, UUID.randomUUID().toString());
        if (!stagingDirectory.mkdirs()) {
            throw new IOException("Could not create the update staging directory.");
        }

        int downloadedFiles = 0;
        long downloadedBytes = 0;
        boolean installed = false;
        try {
            writeFile(new File(stagingDirectory, "manifest.json"), remoteManifest.toString().getBytes(StandardCharsets.UTF_8));
            for (Asset asset : remoteAssets) {
                File destination = resolveAsset(stagingDirectory, asset.path);
                Asset currentAsset = currentAssets.get(asset.path);
                boolean reused = false;
                if (currentAsset != null && currentAsset.sha256.equals(asset.sha256)) {
                    try {
                        copyCurrentAsset(currentPath, asset.path, destination);
                        verifyFile(destination, asset);
                        reused = true;
                    } catch (Exception exception) {
                        deleteRecursively(destination);
                    }
                }
                if (!reused) {
                    downloadAsset(baseUrl, asset, destination);
                    downloadedFiles += 1;
                    downloadedBytes += asset.bytes;
                }
            }

            verifyBundle(stagingDirectory, remoteAssets);
            if (!bundlesDirectory.exists() && !bundlesDirectory.mkdirs()) {
                throw new IOException("Could not create the bundle directory.");
            }
            if (!stagingDirectory.renameTo(bundleDirectory)) {
                throw new IOException("Could not activate the downloaded bundle.");
            }
            installed = true;
            return new DownloadResult(bundleId, downloadedFiles, downloadedBytes, false);
        } finally {
            if (!installed) {
                deleteRecursively(stagingDirectory);
            }
        }
    }

    private JSONObject loadCurrentManifest(String currentPath) throws Exception {
        try {
            if (isBuiltInBundle(currentPath)) {
                InputStream input = getContext().getAssets().open(Bridge.DEFAULT_WEB_ASSET_DIR + "/manifest.json");
                try (InputStream stream = input) {
                    return readJson(stream);
                }
            }
            File manifest = new File(currentPath, "manifest.json");
            if (!manifest.isFile()) {
                return null;
            }
            try (InputStream stream = new FileInputStream(manifest)) {
                return readJson(stream);
            }
        } catch (FileNotFoundException exception) {
            return null;
        }
    }

    private JSONObject readJson(InputStream input) throws Exception {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        transfer(input, output);
        return new JSONObject(new String(output.toByteArray(), StandardCharsets.UTF_8));
    }

    private List<Asset> parseAssets(JSONArray json) throws Exception {
        List<Asset> assets = new ArrayList<>();
        Set<String> paths = new HashSet<>();
        for (int index = 0; index < json.length(); index += 1) {
            Asset asset = new Asset(json.getJSONObject(index));
            if (!paths.add(asset.path)) {
                throw new Exception("Duplicate asset path: " + asset.path);
            }
            assets.add(asset);
        }
        if (!paths.contains("index.html")) {
            throw new Exception("The update does not contain index.html.");
        }
        return assets;
    }

    private Map<String, Asset> parseCurrentAssets(JSONObject manifest) {
        Map<String, Asset> assets = new HashMap<>();
        if (manifest == null) {
            return assets;
        }
        try {
            for (Asset asset : parseAssets(manifest.getJSONArray("assets"))) {
                assets.put(asset.path, asset);
            }
        } catch (Exception ignored) {
            assets.clear();
        }
        return assets;
    }

    private void copyCurrentAsset(String currentPath, String assetPath, File destination) throws Exception {
        if (isBuiltInBundle(currentPath)) {
            AssetManager assets = getContext().getAssets();
            try (InputStream input = assets.open(Bridge.DEFAULT_WEB_ASSET_DIR + "/" + assetPath)) {
                writeStream(input, destination);
            }
            return;
        }
        File source = resolveAsset(new File(currentPath), assetPath);
        try (InputStream input = new FileInputStream(source)) {
            writeStream(input, destination);
        }
    }

    private String readUrl(String url) throws Exception {
        URL target = new URL(url);
        if (!target.getProtocol().equals("https")) {
            throw new Exception("The update URL must use HTTPS.");
        }
        HttpURLConnection connection = (HttpURLConnection) target.openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(30000);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("Accept-Encoding", "identity");
        connection.setRequestProperty("Cache-Control", "no-cache");
        try {
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                throw new IOException("Manifest request failed: HTTP " + status);
            }
            try (InputStream input = connection.getInputStream()) {
                ByteArrayOutputStream output = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    output.write(buffer, 0, read);
                    if (output.size() > MAX_MANIFEST_BYTES) {
                        throw new IOException("The update manifest is too large.");
                    }
                }
                return new String(output.toByteArray(), StandardCharsets.UTF_8);
            }
        } finally {
            connection.disconnect();
        }
    }

    private boolean isBuiltInBundle(String currentPath) {
        return Bridge.DEFAULT_WEB_ASSET_DIR.equals(currentPath) || !new File(currentPath).isDirectory();
    }

    private void downloadAsset(String baseUrl, Asset asset, File destination) throws Exception {
        URL url = buildAssetUrl(baseUrl, asset.path);
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(15000);
        connection.setReadTimeout(60000);
        connection.setRequestProperty("Accept-Encoding", "identity");
        File partial = new File(destination.getPath() + ".part");
        try {
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                throw new IOException("Download failed for " + asset.path + ": HTTP " + status);
            }
            try (InputStream input = connection.getInputStream()) {
                writeStream(input, partial);
            }
            verifyFile(partial, asset);
            File parent = destination.getParentFile();
            if (parent == null || (!parent.exists() && !parent.mkdirs())) {
                throw new IOException("Could not create the asset directory.");
            }
            if (!partial.renameTo(destination)) {
                throw new IOException("Could not store " + asset.path);
            }
        } finally {
            connection.disconnect();
            deleteRecursively(partial);
        }
    }

    private URL buildAssetUrl(String baseUrl, String assetPath) throws Exception {
        URL base = new URL(baseUrl);
        if (!base.getProtocol().equals("https")) {
            throw new Exception("The update URL must use HTTPS.");
        }
        if (base.getQuery() != null || base.getRef() != null) {
            throw new Exception("The update base URL cannot contain a query or fragment.");
        }
        StringBuilder url = new StringBuilder(baseUrl);
        if (baseUrl.charAt(baseUrl.length() - 1) != '/') {
            url.append('/');
        }
        String[] segments = assetPath.split("/");
        for (int index = 0; index < segments.length; index += 1) {
            if (index > 0) {
                url.append('/');
            }
            url.append(URLEncoder.encode(segments[index], StandardCharsets.UTF_8.name()).replace("+", "%20"));
        }
        return new URL(url.toString());
    }

    private File resolveAsset(File root, String path) throws Exception {
        File file = new File(root, path);
        if (!file.getCanonicalPath().startsWith(root.getCanonicalPath() + File.separator)) {
            throw new Exception("Invalid asset path: " + path);
        }
        return file;
    }

    private void verifyBundle(File directory, List<Asset> assets) throws Exception {
        for (Asset asset : assets) {
            verifyFile(resolveAsset(directory, asset.path), asset);
        }
    }

    private void verifyFile(File file, Asset asset) throws Exception {
        if (!file.isFile() || file.length() != asset.bytes) {
            throw new IOException("Size mismatch for " + asset.path);
        }
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream input = new FileInputStream(file)) {
            byte[] buffer = new byte[32768];
            int read;
            while ((read = input.read(buffer)) != -1) {
                digest.update(buffer, 0, read);
            }
        }
        if (!toHex(digest.digest()).equalsIgnoreCase(asset.sha256)) {
            throw new IOException("Checksum mismatch for " + asset.path);
        }
    }

    private String toHex(byte[] bytes) {
        char[] hex = new char[bytes.length * 2];
        char[] digits = "0123456789abcdef".toCharArray();
        for (int index = 0; index < bytes.length; index += 1) {
            int value = bytes[index] & 0xff;
            hex[index * 2] = digits[value >>> 4];
            hex[index * 2 + 1] = digits[value & 0x0f];
        }
        return new String(hex);
    }

    private void writeStream(InputStream input, File destination) throws Exception {
        File parent = destination.getParentFile();
        if (parent == null || (!parent.exists() && !parent.mkdirs())) {
            throw new IOException("Could not create the asset directory.");
        }
        try (OutputStream output = new FileOutputStream(destination)) {
            transfer(input, output);
        }
    }

    private void writeFile(File destination, byte[] content) throws Exception {
        try (OutputStream output = new FileOutputStream(destination)) {
            output.write(content);
        }
    }

    private void transfer(InputStream input, OutputStream output) throws IOException {
        byte[] buffer = new byte[32768];
        int read;
        while ((read = input.read(buffer)) != -1) {
            output.write(buffer, 0, read);
        }
    }

    private void deleteRecursively(File file) {
        if (!file.exists()) {
            return;
        }
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) {
                deleteRecursively(child);
            }
        }
        file.delete();
    }

    private static class Asset {
        final String path;
        final long bytes;
        final String sha256;

        Asset(JSONObject json) throws Exception {
            path = json.getString("path");
            bytes = json.getLong("bytes");
            sha256 = json.getString("sha256");
            if (path.isEmpty() || path.startsWith("/") || path.endsWith("/") || path.contains("\\") || bytes < 0 || !sha256.matches("[0-9a-fA-F]{64}")) {
                throw new Exception("Invalid asset metadata.");
            }
            for (String segment : path.split("/")) {
                if (segment.isEmpty() || segment.equals(".") || segment.equals("..")) {
                    throw new Exception("Invalid asset path: " + path);
                }
            }
        }
    }

    private static class DownloadResult {
        final String bundleId;
        final int downloadedFiles;
        final long downloadedBytes;
        final boolean upToDate;

        DownloadResult(String bundleId, int downloadedFiles, long downloadedBytes, boolean upToDate) {
            this.bundleId = bundleId;
            this.downloadedFiles = downloadedFiles;
            this.downloadedBytes = downloadedBytes;
            this.upToDate = upToDate;
        }
    }
}
