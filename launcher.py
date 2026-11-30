"""Launch the add-on with the existing GridPulse Python environment."""
import os
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path
from urllib.request import urlopen

HERE=Path(__file__).resolve().parent
roots=[]
for parent in (HERE,*list(HERE.parents)[:3]):
    for location in (parent,parent/"GridPulse",parent/"GridPulse"/"GridPulse"):
        if location not in roots:
            roots.append(location)
classic=next((p for p in roots if (p/"app.py").is_file() and (p/"requirements.txt").is_file() and (p/"core.py").is_file()),None)
if not classic:
    classic=next((p for p in roots if (p/"app.py").is_file() and (p/"web").is_dir() and p.name.lower()=="gridpulse"),None)
env=dict(os.environ)
env["PYTHONPATH"]=os.pathsep.join([str(HERE)]+([str(classic)] if classic else [])+([env["PYTHONPATH"]] if env.get("PYTHONPATH") else []))
if classic:
    env["GRIDPULSE_CLASSIC_ROOT"]=str(classic)
candidates=[p/".venv"/("Scripts/python.exe" if os.name=="nt" else "bin/python") for p in roots]
candidates.append(Path(sys.executable))
python=next((p for p in candidates if p.is_file() and subprocess.run([str(p),"-c","import fastapi, uvicorn"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0),None)
if python is None:
    print("Open the extracted upgrade folder beside your original GridPulse folder and .venv, then try again.")
    print("For a new installation use: python -m pip install fastapi uvicorn")
    sys.exit(1)
if "--refresh" in sys.argv:
    sys.exit(subprocess.call([str(python),"-m","gridpulse_global.markets"],env=env,cwd=HERE))
port=None
for n in range(8010,8020):
    with socket.socket() as sock:
        try:
            sock.bind(("127.0.0.1",n))
            port=n
            break
        except OSError:
            continue
if port is None:
    sys.exit("Ports 8010 to 8019 are in use. Close an older GridPulse window and retry.")
url=f"http://127.0.0.1:{port}"
def open_when_ready():
    for unused in range(100):
        try:
            with urlopen(url+"/api/v2/about",timeout=1) as result:
                if b"GridPulse Global" in result.read():
                    webbrowser.open(url)
                    return
        except OSError:
            pass
        time.sleep(0.3)
if "--no-browser" not in sys.argv:
    threading.Thread(target=open_when_ready,daemon=True).start()
print("GridPulse Global:",url,"\nKeep this window open while using the dashboard.",flush=True)
try:
    sys.exit(subprocess.call([str(python),"-m","uvicorn","gridpulse_global.server:app","--host","127.0.0.1","--port",str(port)],env=env,cwd=classic or HERE))
except KeyboardInterrupt:
    pass
