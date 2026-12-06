#!/usr/bin/env python3
"""Export the Investments Dashboard workbook to JSON for the site.

Usage:
    python scripts/export_investments.py path/to/Mesinovic_Investments_Dashboard.xlsx [out.json]

Reads the input cells (rows 5+ under the header in row 4) of the US Stocks,
ASX Stocks, World Stocks and Top ETFs sheets, plus the Sources & Notes sheet,
and writes public/data/investments.json, which the site's Investments tab reads.
Needs: pip install openpyxl
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from openpyxl import load_workbook

STOCK_KEYS = {
    "Rank": "rank", "Ticker": "ticker", "Company": "name", "Exchange": "exchange",
    "Country": "country", "Sector": "sector", "Currency": "currency",
    "Price (local)": "price", "Mkt Cap (US$bn)": "marketCapBn", "Mkt Cap (A$bn)": "marketCapBn",
    "7-Day Change": "change", "Day Change": "change",
}
ETF_KEYS = {
    "Rank": "rank", "Ticker": "ticker", "Fund": "name", "Category": "category",
    "Expense Ratio": "expenseRatio", "AUM (US$bn)": "aumBn", "YTD Return": "ytdReturn",
}


def read_table(ws, keys):
    headers = [c.value for c in ws[4]]
    rows = []
    for r in range(5, ws.max_row + 1):
        if not isinstance(ws.cell(r, 1).value, (int, float)):
            break  # first non-ranked row ends the table
        item = {}
        for col, h in enumerate(headers, start=1):
            if h in keys and keys[h] not in item:  # first matching column wins (ASX also has a US$ formula column)
                v = ws.cell(r, col).value
                item[keys[h]] = None if v in ("n/a", "") else v
        rows.append(item)
    return rows, headers


def main():
    src = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).resolve().parent.parent / "public" / "data" / "investments.json"
    wb = load_workbook(src)  # inputs are plain values, so no recalculation is needed
    notes = wb["Sources & Notes"]
    audusd = float(notes["B6"].value)

    sections = {}
    for key, sheet in (("us", "US Stocks"), ("asx", "ASX Stocks"), ("world", "World Stocks")):
        ws = wb[sheet]
        rows, headers = read_table(ws, STOCK_KEYS)
        total = sum(x["marketCapBn"] or 0 for x in rows)
        for x in rows:
            x["share"] = round(x["marketCapBn"] / total, 4) if total else None
            if key == "asx":
                x["marketCapUsdBn"] = round(x["marketCapBn"] * audusd, 2)
        sections[key] = {
            "title": ws["A1"].value,
            "subtitle": ws["A2"].value,
            "capCurrency": "AUD" if key == "asx" else "USD",
            "changeLabel": next(h for h in headers if h in ("7-Day Change", "Day Change")),
            "rows": rows,
        }
    etf_ws = wb["Top ETFs"]
    etfs, _ = read_table(etf_ws, ETF_KEYS)
    sections["etfs"] = {"title": etf_ws["A1"].value, "subtitle": etf_ws["A2"].value, "rows": etfs}

    sources = []
    for r in range(11, notes.max_row + 1):
        if not notes.cell(r, 2).value or not str(notes.cell(r, 3).value or "").startswith("http"):
            break
        sources.append({k: notes.cell(r, c).value for c, k in enumerate(["sheet", "source", "url", "asOf", "notes"], start=1)})

    payload = {
        "asOf": str(notes["B7"].value),
        "audUsd": audusd,
        "exportedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "workbook": src.name,
        **sections,
        "sources": sources,
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n")
    print(f"Wrote {out} ({len(etfs)} ETFs, {sum(len(sections[k]['rows']) for k in ('us', 'asx', 'world'))} stocks)")


if __name__ == "__main__":
    main()
