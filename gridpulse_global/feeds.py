"""Public, read-only telemetry. Every displayed value has a source timestamp."""
import json
import re
import threading
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from urllib.request import Request, urlopen

from .markets import AGENT, value_or_none

KPX = "https://new.kpx.or.kr/powerinfoSubmain.es?mid=a10404030000"
ATLAS = "https://www.energymap.in/developer/endpoints/grid"
ELEXON = "https://bmrs.elexon.co.uk/system-demand"
FEEDS = {
    "gujarat": ("Gujarat","India Energy Atlas",ATLAS,15),
    "maharashtra": ("Maharashtra","India Energy Atlas",ATLAS,15),
    "korea": ("South Korea market","Korea Power Exchange",KPX,5),
    "britain": ("Great Britain","Elexon",ELEXON,30),
}
locks = {key: threading.Lock() for key in FEEDS}
memory = {}
recent = defaultdict(dict)

class VisibleText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.hidden = 0
    def handle_starttag(self, tag, attrs):
        if tag in ("script","style"):
            self.hidden += 1
    def handle_endtag(self, tag):
        if tag in ("script","style"):
            self.hidden = max(0,self.hidden-1)
    def handle_data(self, data):
        if not self.hidden and data.strip():
            self.parts.append(data.strip())

def fetch(url, html=False):
    with urlopen(Request(url,headers={"User-Agent":AGENT}),timeout=10) as stream:
        raw = stream.read(4_000_001)
        if len(raw)>4_000_000:
            raise ValueError("Provider response exceeds the expected size")
        if html:
            return raw.decode(stream.headers.get_content_charset() or "utf-8",errors="replace")
        return json.loads(raw)

def parse_kpx(html):
    page = VisibleText()
    page.feed(html)
    words = " ".join(page.parts)
    load = re.search(r"현재\s*수요\s*\(\s*전력시장\s*\)\s*([\d,]+(?:\.\d+)?)\s*MW",words,re.I)
    if load is None:
        raise ValueError("KPX market-demand field unavailable")
    stamps = list(re.finditer(r"(\d{4})\s*[.-]\s*(\d{1,2})\s*[.-]\s*(\d{1,2})\s*(?:\([^)]{1,8}\))?\s*(\d{1,2}):(\d{2})",words[max(0,load.start()-1700):load.start()]))
    if not stamps:
        raise ValueError("KPX timestamp unavailable")
    stamp = datetime(*map(int,stamps[-1].groups()),tzinfo=timezone(timedelta(hours=9)))
    return [(stamp.isoformat(),float(load[1].replace(",","")))]

def parse_state(payload):
    payload = payload.get("data",payload)
    return [(b.get("block_start_utc"),b.get("demand_mw")) for b in payload.get("blocks",[]) if b.get("kind")=="actual"]

def parse_elexon(payload):
    return [(b.get("startTime"),b.get("initialDemandOutturn")) for b in payload.get("data",[]) if isinstance(b,dict)]

def read_provider(key):
    if key=="korea":
        return parse_kpx(fetch(KPX,html=True))
    if key=="britain":
        end=datetime.now(timezone.utc)
        first=(end-timedelta(days=1)).date().isoformat()
        last=end.date().isoformat()
        url=f"https://data.elexon.co.uk/bmrs/api/v1/demand/outturn?settlementDateFrom={first}&settlementDateTo={last}&format=json"
        return parse_elexon(fetch(url))
    return parse_state(fetch("https://api.energymap.in/api/v1/states/"+key+"/demand-15min?hours=24"))

def telemetry(key):
    name, provider, source, interval = FEEDS[key]
    with locks[key]:
        previous = memory.get(key)
        if not previous or time.monotonic()-previous[0]>=60:
            issue=None
            try:
                valid={}
                now=datetime.now(timezone.utc)
                for stamp, raw in read_provider(key):
                    if not isinstance(stamp,str):
                        continue
                    try:
                        dt=datetime.fromisoformat(stamp.replace("Z","+00:00"))
                    except ValueError:
                        continue
                    number=value_or_none(raw)
                    if dt.tzinfo and number is not None and dt<=now+timedelta(minutes=2):
                        valid[dt.astimezone(timezone.utc).isoformat(timespec="seconds")]=number
                if not valid:
                    raise ValueError("No timestamped measurements")
                recent[key].update(valid)
                recent[key]=dict(sorted(recent[key].items())[-300:])
            except (OSError,ValueError,TypeError,AttributeError,KeyError):
                issue="Provider unavailable or no measured blocks returned."
            memory[key]=(time.monotonic(),issue)
        rows=sorted(recent[key].items())
        issue=memory[key][1]
    age=None
    if rows:
        age=max(0,round((datetime.now(timezone.utc)-datetime.fromisoformat(rows[-1][0])).total_seconds()/60))
    status="unavailable" if age is None else ("delayed" if age>2*interval else "recent")
    return {"area":name,"provider":provider,"source":source,"unit":"MW","interval_minutes":interval,
            "rows":rows,"age_minutes":age,"status":status,"issue":issue}
