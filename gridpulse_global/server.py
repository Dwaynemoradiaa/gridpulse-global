"""ASGI entry point: python -m uvicorn gridpulse_global.server:app"""
import importlib
import json
import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.request import Request, urlopen

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .feeds import FEEDS, telemetry
from .markets import PACKAGE, SEED, market_report

@asynccontextmanager
async def lifespan(_app):
    if classic:
        async with legacy.router.lifespan_context(legacy):
            yield
    else:
        yield

app=FastAPI(lifespan=lifespan,title="GridPulse Global",version="2.0",description="Monthly electricity demand, rolling model evaluation and timestamped grid telemetry.")
public=PACKAGE/"web"
app.mount("/station",StaticFiles(directory=str(public)),name="station")

classic=False
classic_error=None
classic_root=os.environ.get("GRIDPULSE_CLASSIC_ROOT")
candidate=Path(classic_root) if classic_root else PACKAGE.parent
if (candidate/"app.py").is_file():
    sys.path.insert(0,str(candidate))
    try:
        legacy=importlib.import_module("app").app
        classic=True
    except Exception as exc:
        classic_error=f"Original app could not start ({type(exc).__name__})."

@app.get("/",include_in_schema=False)
def home():
    return FileResponse(public/"index.html")

@app.get("/api/v2/about")
def about():
    return {"service":"GridPulse Global","version":"2.0","classic":classic,"classic_error":classic_error,
            "markets":[{"code":c,"name":item["name"],"region":item["region"]} for c,item in SEED.items()],
            "feeds":list(FEEDS)}

def report_for(code):
    code=code.upper()
    if code not in SEED:
        raise HTTPException(404,"Unknown country code")
    return market_report(code)

@app.get("/api/v2/markets/{code}")
def market(code:str):
    return report_for(code)

@app.get("/api/v2/compare")
def compare(left:str="IND", right:str="KOR"):
    a,b=report_for(left),report_for(right)
    if a["code"]==b["code"]:
        raise HTTPException(422,"Select two different countries")
    other=dict(b["rows"])
    rows=[[m,v,other[m]] for m,v in a["rows"] if m in other]
    return {"left":a["code"],"right":b["code"],"unit":"TWh","rows":rows,"latest_common":rows[-1] if rows else None}

@app.get("/api/v2/export/{code}")
def export(code:str):
    data=report_for(code)
    csv="country,month,demand_twh\r\n"+"".join(f'{data["code"]},{m},{v}\r\n' for m,v in data["rows"])
    return Response(csv,media_type="text/csv",headers={"Content-Disposition":f'attachment; filename="gridpulse-{data["code"].lower()}.csv"'})

@app.get("/api/v2/feeds/{feed}")
def feed(feed:str):
    if feed not in FEEDS:
        raise HTTPException(404,"Unknown monitor")
    return telemetry(feed)

class Question(BaseModel):
    code:str=Field(min_length=3,max_length=3)
    question:str=Field(min_length=1,max_length=400)

def route_question(question):
    q=question.lower()
    for intent,words in (("accuracy",("error","accuracy","mae","backtest")),("forecast",("forecast","predict","next")),
                         ("peak",("peak","highest","maximum")),("latest",("latest","recent","last reading","last month"))):
        if any(word in q for word in words):
            return intent
    return "unsupported"

def choose_tool(question):
    name=os.environ.get("GRIDPULSE_OLLAMA_MODEL","").strip()
    fallback=route_question(question)
    if not name:
        return fallback,"Data tools"
    options=["latest","peak","forecast","accuracy","unsupported"]
    payload={"model":name,"stream":False,"options":{"temperature":0},
             "format":{"type":"object","properties":{"tool":{"type":"string","enum":options}},"required":["tool"]},
             "messages":[{"role":"system","content":"Select exactly one allowed tool for the user's electricity question. Choose unsupported for anything outside latest monthly demand, peak demand, next-month forecast and model accuracy."},{"role":"user","content":question}]}
    try:
        req=Request("http://127.0.0.1:11434/api/chat",data=json.dumps(payload).encode(),headers={"Content-Type":"application/json"})
        with urlopen(req,timeout=12) as response:
            tool=json.loads(json.load(response)["message"]["content"])["tool"]
        if tool in options:
            return tool,"Local LLM + data tools"
    except (OSError,KeyError,ValueError,TypeError):
        pass
    return fallback,"Data tools (local model unavailable)"

@app.post("/api/v2/ask")
def ask(item:Question):
    data=report_for(item.code)
    tool,mode=choose_tool(item.question)
    rows,model=data["rows"],data["model"]
    if tool in ("latest","peak"):
        m,v=rows[-1] if tool=="latest" else max(rows,key=lambda r:r[1])
        label="Latest reported demand" if tool=="latest" else "Highest month in the available history"
        answer=f'{label} for {data["name"]}: {v:g} TWh in {m}.'
    elif tool=="forecast" and model["forecast"] is not None:
        answer=f'{data["name"]} model forecast for {model["next_month"]}: {model["forecast"]:g} TWh.'
    elif tool=="accuracy" and model["mae"] is not None:
        answer=f'Across {len(model["trials"])} rolling test months, model mean absolute error was {model["mae"]:g} TWh. The seasonal baseline scored {model["baseline_mae"]:g} TWh.'
    elif tool in ("forecast","accuracy"):
        answer="This series has too few aligned monthly observations to score the model."
    else:
        answer="I can look up the latest month, find a peak, forecast one month ahead or check model error. Which would you like?"
    return {"tool":tool,"mode":mode,"code":data["code"],"answer":answer,"source":data["source"]}

if classic:
    app.mount("/classic",legacy,name="classic")
    app.mount("/",legacy,name="legacy-routes")
