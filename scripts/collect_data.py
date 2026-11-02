"""Collect and normalize free 5-minute market data for Stock Trainer.

The script keeps the provider behind a small adapter boundary. AKShare is used
when available; tests and CI can pass a local CSV fixture with --input instead.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import json
import os
import random
from dataclasses import asdict, dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import Iterable


@dataclass(frozen=True)
class Bar:
    symbol: str
    exchange: str
    timestamp: str
    tradeDate: str
    open: float
    high: float
    low: float
    close: float
    volume: float
    amount: float | None = None


def parse_float(value: str | None) -> float:
    return float((value or "0").replace(",", ""))


def normalize_csv(path: Path, symbol: str, exchange: str) -> list[Bar]:
    bars: list[Bar] = []
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        for row in csv.DictReader(handle):
            timestamp = row.get("timestamp") or row.get("时间") or row.get("日期")
            if not timestamp:
                continue
            parsed = timestamp.replace("/", "-").replace(" ", "T")
            if len(parsed) == 16:
                parsed += ":00"
            trade_date = parsed[:10]
            bars.append(Bar(symbol, exchange, parsed, trade_date, parse_float(row.get("open") or row.get("开盘")), parse_float(row.get("high") or row.get("最高")), parse_float(row.get("low") or row.get("最低")), parse_float(row.get("close") or row.get("收盘")), parse_float(row.get("volume") or row.get("成交量")), parse_float(row.get("amount") or row.get("成交额"))))
    return sorted(bars, key=lambda item: item.timestamp)


def normalize_akshare(symbol: str, exchange: str, start: str, end: str) -> list[Bar]:
    try:
        import akshare as ak  # type: ignore
    except ImportError as exc:
        raise SystemExit("AKShare is not installed; run pip install akshare") from exc
    frame = ak.stock_zh_a_hist_min_em(symbol=symbol, period="5", start_date=start, end_date=end, adjust="")
    bars: list[Bar] = []
    for row in frame.to_dict("records"):
        timestamp = str(row.get("时间") or row.get("日期"))
        bars.append(Bar(symbol, exchange, timestamp.replace(" ", "T"), timestamp[:10], parse_float(str(row.get("开盘"))), parse_float(str(row.get("最高"))), parse_float(str(row.get("最低"))), parse_float(str(row.get("收盘"))), parse_float(str(row.get("成交量"))), parse_float(str(row.get("成交额")))))
    return sorted(bars, key=lambda item: item.timestamp)


def validate(bars: Iterable[Bar]) -> list[str]:
    problems: list[str] = []
    seen: set[tuple[str, str]] = set()
    previous: str | None = None
    for bar in bars:
        if previous and bar.timestamp <= previous:
            problems.append(f"timestamps are not strictly increasing at {bar.timestamp}")
        previous = bar.timestamp
        key = (bar.symbol, bar.timestamp)
        if key in seen:
            problems.append(f"duplicate bar {bar.symbol} {bar.timestamp}")
        seen.add(key)
        if bar.high < max(bar.open, bar.close, bar.low) or bar.low > min(bar.open, bar.close, bar.high):
            problems.append(f"invalid OHLC at {bar.timestamp}")
        if bar.volume < 0 or (bar.amount is not None and bar.amount < 0):
            problems.append(f"negative turnover at {bar.timestamp}")
    return problems


def write_release(bars: list[Bar], output: Path, release_id: str, min_bars_per_day: int) -> dict:
    output.mkdir(parents=True, exist_ok=True)
    grouped: dict[tuple[str, str, str], list[Bar]] = {}
    for bar in bars:
        grouped.setdefault((bar.symbol, bar.timestamp[:4], bar.timestamp[5:7]), []).append(bar)

    shards = []
    for (symbol, year, month), items in sorted(grouped.items()):
        relative = Path("bars") / symbol / year / f"{month}.json.gz"
        target = output / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        payload = {"symbol": symbol, "interval": "5m", "bars": [[item.timestamp, item.open, item.high, item.low, item.close, item.volume, item.amount] for item in items]}
        with gzip.open(target, "wt", encoding="utf-8") as handle:
            json.dump(payload, handle, ensure_ascii=False, separators=(",", ":"))
        shards.append({"symbol": symbol, "from": items[0].tradeDate, "to": items[-1].tradeDate, "key": f"releases/{release_id}/{relative.as_posix()}", "bar_count": len(items)})

    by_symbol: dict[str, list[Bar]] = {}
    for bar in bars:
        by_symbol.setdefault(bar.symbol, []).append(bar)
    symbols = []
    for symbol, items in sorted(by_symbol.items()):
        days = sorted({item.tradeDate for item in items})
        counts: dict[str, int] = {}
        for item in items:
            counts[item.tradeDate] = counts.get(item.tradeDate, 0) + 1
        complete_dates = [day for day in days if counts[day] >= min_bars_per_day]
        symbols.append({"symbol": symbol, "exchange": items[0].exchange, "first_date": days[0], "last_date": days[-1], "complete_days": len(complete_dates), "complete_dates": complete_dates, "bar_count": len(items)})
    manifest = {"releaseId": release_id, "interval": "5m", "generatedAt": datetime.utcnow().isoformat() + "Z", "stockCount": len(symbols), "availableDays": max((item["complete_days"] for item in symbols), default=0), "symbols": symbols, "shards": shards}
    manifest_path = output / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, help="local CSV fixture; provider integration can supply this file")
    parser.add_argument("--provider", choices=("csv", "akshare"), default="csv")
    parser.add_argument("--symbol", default="600000")
    parser.add_argument("--exchange", default="SH")
    parser.add_argument("--output", type=Path, default=Path("build/data"))
    parser.add_argument("--release", default=datetime.utcnow().strftime("%Y%m%dT%H%M%SZ"))
    parser.add_argument("--start", default="2025-01-01 09:30:00")
    parser.add_argument("--end", default="2025-01-31 15:00:00")
    parser.add_argument("--min-bars-per-day", type=int, default=48)
    args = parser.parse_args()
    if args.provider == "akshare":
        bars = normalize_akshare(args.symbol, args.exchange, args.start, args.end)
    else:
        if not args.input:
            raise SystemExit("--input is required for the csv provider")
        bars = normalize_csv(args.input, args.symbol, args.exchange)
    problems = validate(bars)
    if problems:
        raise SystemExit("data validation failed:\n" + "\n".join(problems[:20]))
    if args.min_bars_per_day < 1:
        raise SystemExit("--min-bars-per-day must be positive")
    manifest = write_release(bars, args.output / args.release, args.release, args.min_bars_per_day)
    print(json.dumps({"release": args.release, "bars": len(bars), "stocks": manifest["stockCount"]}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
