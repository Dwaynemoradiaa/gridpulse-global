"""International monthly demand, provider imports and rolling-origin evaluation."""
import csv
import io
import json
import math
import os
import re
import sqlite3
from contextlib import closing
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

PACKAGE = Path(__file__).resolve().parent
DATA_DIR = Path(os.getenv("GRIDPULSE_GLOBAL_DATA") or Path.home() / ".gridpulse-global")
DATABASE = DATA_DIR / "monthly.sqlite3"
SOURCE = "https://www.worldpowermonitor.com/data/files/ember-monthly-generation.csv"
SOURCE_PAGE = "https://www.worldpowermonitor.com/data/ember-monthly/"
SEED = {item["code"]: item for item in json.loads((PACKAGE / "snapshot.json").read_text(encoding="utf-8"))}
MONTH = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")
AGENT = "GridPulse/2.0 (public electricity data dashboard)"

def utcnow():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")

def month_id(month):
    return int(month[:4]) * 12 + int(month[5:]) - 1

def month_name(index):
    year, zero_month = divmod(index, 12)
    return f"{year:04d}-{zero_month + 1:02d}"

def value_or_none(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if not isinstance(value, bool) and math.isfinite(number) and number >= 0 else None

def read_rows(code):
    values = dict(SEED[code]["rows"])
    imported = set()
    synced = None
    if DATABASE.exists():
        with closing(sqlite3.connect(DATABASE, timeout=12)) as conn:
            if conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='demand'").fetchone():
                for period, value, stamp in conn.execute("SELECT period,twh,imported FROM demand WHERE code=? ORDER BY period", (code,)):
                    values[period] = value
                    synced = max(synced or stamp, stamp)
                    imported.add(period)
    return sorted(values.items()), synced, imported

def refresh_archive():
    current_month = date.today().strftime("%Y-%m")
    results = {}
    request = Request(SOURCE, headers={"User-Agent": AGENT, "Accept": "text/csv"})
    with urlopen(request, timeout=45) as stream:
        reader = csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig", newline=""))
        if not {"iso3","month","metric","value","unit"}.issubset(reader.fieldnames or ()):
            raise ValueError("The upstream CSV headers have changed")
        for row in reader:
            code, period = row["iso3"], row["month"]
            if code not in SEED or row["metric"] != "demand" or row["unit"] != "TWh":
                continue
            number = value_or_none(row["value"])
            if not MONTH.fullmatch(period or "") or period >= current_month or number is None:
                continue
            key = (code, period)
            if key in results and results[key] != number:
                raise ValueError("Conflicting demand measurements in the source")
            results[key] = number
    for code, market in SEED.items():
        months = [p for c, p in results if c == code]
        if len(months) < 18 or max(months) < market["rows"][-1][0]:
            raise ValueError("Source returned incomplete coverage for " + code)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    stamp = utcnow()
    with closing(sqlite3.connect(DATABASE, timeout=30)) as conn, conn:
        conn.execute("CREATE TABLE IF NOT EXISTS demand (code TEXT NOT NULL, period TEXT NOT NULL, twh REAL NOT NULL, imported TEXT NOT NULL, PRIMARY KEY(code,period))")
        conn.executemany("INSERT INTO demand VALUES(?,?,?,?) ON CONFLICT(code,period) DO UPDATE SET twh=excluded.twh, imported=excluded.imported", ((code, month, number, stamp) for (code, month), number in results.items()))
    return {"rows": len(results), "markets": len(SEED), "synced_at": stamp}

def one_ahead(history, target):
    # Predict the year-over-year change using only changes visible before target.
    if any(i not in history for i in (target-12, target-1, target-13)):
        return None
    pairs = [(history[i-1]-history[i-13], history[i]-history[i-12])
             for i in history if i < target and all(j in history for j in (i-1,i-12,i-13))]
    if len(pairs) < 2:
        return None
    observed = [value for i,value in history.items() if i < target]
    ridge = max(1e-6, 4 * (0.02 * sum(observed) / len(observed)) ** 2)
    weight = sum(x*y for x,y in pairs)/(sum(x*x for x,y in pairs) + ridge)
    weight = max(0.0, min(1.0, weight))
    return max(0.0, history[target-12] + weight*(history[target-1]-history[target-13]))

def evaluate(rows):
    history = {month_id(p): v for p,v in rows}
    last = max(history)
    trials = []
    for t in range(last-5, last+1):
        if t not in history:
            continue
        forecast = one_ahead(history,t)
        if forecast is not None:
            trials.append({"month":month_name(t),"actual":history[t],"model":round(forecast,3),"baseline":history[t-12]})
    next_value = one_ahead(history,last+1)
    def error(field):
        return round(sum(abs(t["actual"]-t[field]) for t in trials)/len(trials),3) if trials else None
    return {"model":"Seasonal ridge adjustment","baseline":"Same month last year",
            "next_month":month_name(last+1),"forecast":round(next_value,3) if next_value is not None else None,
            "mae":error("model"),"baseline_mae":error("baseline"),"trials":trials}

def market_report(code):
    rows, synced, imported = read_rows(code)
    item = SEED[code]
    return {"code":code,"name":item["name"],"region":item["region"],"unit":"TWh",
            "cadence":"monthly","source":SOURCE_PAGE if synced else item["url"],"synced_at":synced,
            "precision":"CSV values" if len(imported)==len(rows) else ("CSV and rounded archive" if imported else "Rounded published table"),
            "rows":rows,"model":evaluate(rows)}

if __name__ == "__main__":
    try:
        print(json.dumps(refresh_archive(), indent=2))
    except (OSError, ValueError, csv.Error, sqlite3.Error) as exc:
        raise SystemExit("Refresh failed. Previous readings remain available. " + str(exc))
