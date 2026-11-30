"use strict";
(() => {
const seed=window.GRIDPULSE_ARCHIVE, preview=Boolean(window.GRIDPULSE_PREVIEW);
const by=id=>document.getElementById(id), esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const read=(k,d)=>{try{return localStorage.getItem("gp2."+k)??d}catch(e){return d}};
const save=(k,v)=>{try{localStorage.setItem("gp2."+k,v)}catch(e){}};
const fmt=(v,places=2)=>Number.isFinite(v)?v.toLocaleString("en-US",{maximumFractionDigits:places}):"—";
const month=p=>new Date(p+"-15T12:00:00Z").toLocaleDateString("en-GB",{month:"short",year:"numeric",timeZone:"UTC"});
const options=(list,selected)=>list.map(([v,t])=>'<option value="'+esc(v)+'"'+(v===selected?' selected':'')+'>'+esc(t)+'</option>').join("");
const roleNames={home:"Overview",operator:"Operator",analyst:"Analyst",developer:"Developer"};
const headings={home:["Electricity observatory","Electricity demand","Explore eight power markets and follow the latest published demand in each."],operator:["Operations desk","Grid monitor","Watch measured grid load and keep a demand threshold for the selected country."],analyst:["Forecast laboratory","Demand analysis","Compare countries over the same months and check how the forecast performed."],developer:["Developer workspace","Grid data API","Inspect data, see where it came from and export a country’s demand history."]};
const feedOptions={IND:[["gujarat","Gujarat"],["maharashtra","Maharashtra"]],KOR:[["korea","South Korea market"]],GBR:[["britain","Great Britain"]]};
const modeQuery=window.matchMedia("(prefers-reduced-motion: reduce)");
const state={role:"home",code:"IND",other:"KOR",market:null,rival:null,motion:read("motion",modeQuery.matches?"off":"on")!=="off"&&!modeQuery.matches,theme:read("theme","dark"),token:0,indexed:false};
const caches=new Map(), charts=[];let replay=0,poll=0,netFrame=0,liveAbort=null,feedAttempt=0;
const marketList=Object.values(seed).map(x=>[x.code,x.name]);
function metric(label,v,u,note){return '<div class="metric"><div class="label">'+esc(label)+'</div><div class="big">'+esc(v)+(u?'<span class="u">'+esc(u)+'</span>':'')+'</div><div class="sub">'+esc(note)+'</div></div>'}
function head(title,note){return '<div class="sectionhead"><h2>'+esc(title)+'</h2><p>'+esc(note)+'</p></div>'}
function panel(kicker,title,contents){return '<section class="panel"><div class="panelhead"><div><div class="over">'+esc(kicker)+'</div><h2>'+esc(title)+'</h2></div></div>'+contents+'</section>'}
function link(label,url){return '<a class="textlink" target="_blank" rel="noopener" href="'+esc(url)+'">'+esc(label)+' ↗</a>'}
function chrono(a,b){const bvals=new Map(b.rows);return a.rows.filter(r=>bvals.has(r[0])).map(r=>[r[0],r[1],bvals.get(r[0])])}
function palette(){let css=getComputedStyle(document.documentElement);return ["--green","--amber","--line","--muted"].map(n=>css.getPropertyValue(n).trim())}
function sizeCanvas(cv){const rect=cv.getBoundingClientRect(),w=Math.max(1,rect.width),h=Math.max(1,rect.height),d=Math.min(window.devicePixelRatio||1,2);if(cv.width!==Math.round(w*d)||cv.height!==Math.round(h*d)){cv.width=Math.round(w*d);cv.height=Math.round(h*d)}const ctx=cv.getContext("2d");ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);return [ctx,w,h]}
function paintNetwork(t){
 const [ctx,w,h]=sizeCanvas(by("network"));if(w<3||h<3)return;
 const px=x=>x*w,py=y=>y*h;
 const amber="#ffca80",mint="#a5f3d0";
 ctx.fillStyle="#abdab209";for(let i=0;i<70;i++)ctx.fillRect((i*197)%w,(i*61)%h,2,2);
 function land(fill,base,amp){ctx.fillStyle=fill;ctx.beginPath();ctx.moveTo(0,h);for(let x=0;x<=w+8;x+=8){const y=py(base+amp*(Math.sin(x/90)+.62*Math.sin(x/38)));ctx.lineTo(x,y)}ctx.lineTo(w,h);ctx.fill()}
 land("#345652",.80,.030);land("#264742",.87,.033);land("#193831",.96,.022);
 const posts=[[-.09,.54,.40],[.23,.40,.53],[.60,.15,.77],[.97,.43,.55],[1.19,.49,.47]];
 function stroke(x1,y1,x2,y2,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
 function point(p,level,side){const cx=px(p[0]),top=py(p[1]),ht=py(p[2]);return [cx+side*ht*(.135+level*.019),top+ht*(.17+level*.12)]}
 for(const p of posts){
 const cx=px(p[0]),top=py(p[1]),ht=py(p[2]),base=top+ht,edge=ht*.135,col="#9bb9a4";
 stroke(cx,top,cx-edge,base,col,1.55);stroke(cx,top,cx+edge,base,col,1.55);
 for(let j=1;j<8;j++){const u=j/8,v=(j+1)/8,x1=u*edge,x2=v*edge,y1=top+u*ht,y2=top+v*ht;stroke(cx-x1,y1,cx+x2,y2,col,.75);stroke(cx+x1,y1,cx-x2,y2,col,.75)}
 for(let j=0;j<3;j++){const [a,y]=point(p,j,-1),[b]=point(p,j,1);stroke(a,y,b,y,col,1.5);stroke(a,y,cx,y-ht*.085,col);stroke(b,y,cx,y-ht*.085,col);stroke(a,y,a,y+4,amber);stroke(b,y,b,y+4,amber)}
 }
 for(let i=0;i<posts.length-1;i++)for(let j=0;j<3;j++)for(const side of [-1,1]){
 const [x,y]=point(posts[i],j,side),[u,v]=point(posts[i+1],j,side),sag=Math.min(42,Math.abs(u-x)*.20);
 ctx.beginPath();ctx.moveTo(x,y+4);ctx.quadraticCurveTo((x+u)/2,(y+v)/2+sag+4,u,v+4);ctx.strokeStyle=side===1?"#a5bd9a99":"#75948c70";ctx.lineWidth=side===1?1.2:.75;ctx.stroke();
 if(side===1&&j!==1){const q=(t/5200+i*.32+j*.21)%1,yy=(1-q)*y+q*v+2*q*(1-q)*sag+4,xx=x+(u-x)*q;ctx.beginPath();ctx.arc(xx,yy,2.1,0,Math.PI*2);ctx.shadowBlur=8;ctx.shadowColor=j===0?mint:amber;ctx.fillStyle=ctx.shadowColor;ctx.fill();ctx.shadowBlur=0}
 }
}
let lastFrame=0;
function netLoop(t){if(document.hidden){netFrame=0;return}if(t-lastFrame>38){paintNetwork(t);lastFrame=t}netFrame=state.motion?requestAnimationFrame(netLoop):0}
function applyPrefs(){document.documentElement.dataset.theme=state.theme;document.documentElement.dataset.motion=state.motion?"on":"off";by("theme").textContent=state.theme==="dark"?"Light theme":"Dark theme";by("motion").textContent=state.motion?"Pause motion":"Resume motion";by("motion").setAttribute("aria-pressed",String(!state.motion));cancelAnimationFrame(netFrame);paintNetwork(1700);if(state.motion&&!document.hidden)netFrame=requestAnimationFrame(netLoop);charts.forEach(c=>c.draw());}
function stopReplay(){clearInterval(replay);replay=0;const b=by("play");if(b){b.textContent="Play history";b.setAttribute("aria-pressed","false")}}
function clearWorkspace(){stopReplay();clearInterval(poll);if(liveAbort)liveAbort.abort();feedAttempt++;charts.splice(0).forEach(c=>c.dispose());by("body").setAttribute("aria-busy","true");by("notice").textContent=""}
function chartMarkup(id){return '<div class="chart" id="'+id+'-wrap"><canvas id="'+id+'" aria-hidden="true"></canvas></div>'}
function drawChart(id,rows,colorsCount=1,selected=null,unit="TWh",onPick=null){
 const cv=by(id);if(!cv||!rows.length)return;let active=selected;
 function draw(){
  const [ctx,w,h]=sizeCanvas(cv),colors=palette();if(w<10||h<10)return;
  const vals=rows.flatMap(r=>r.slice(1,colorsCount+1)).filter(Number.isFinite);if(!vals.length)return;let min=Math.min(...vals),max=Math.max(...vals);let margin=(max-min)*.18||Math.max(1,max*.03);min=Math.max(0,min-margin);max+=margin;
  const padL=w<360?34:44,padR=12,top=12,base=h-25,plot=w-padL-padR;
  const x=i=>padL+(rows.length===1?.5:i/(rows.length-1))*plot,y=v=>base-(v-min)/(max-min)*(base-top);
  ctx.font="11px monospace";ctx.textAlign="right";for(let n=0;n<4;n++){const val=min+(max-min)*n/3,hy=y(val);ctx.strokeStyle=colors[2];ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(padL,hy);ctx.lineTo(w-padR,hy);ctx.stroke();ctx.fillStyle=colors[3];ctx.fillText(fmt(val,max>200?0:1),padL-4,hy+3)}
  for(let j=1;j<=colorsCount;j++){ctx.beginPath();const idx=rows.map((r,i)=>Number.isFinite(r[j])?i:-1).filter(i=>i>=0);if(!idx.length)continue;
   for(let k=0;k<idx.length;k++){const i=idx[k];if(k===0||idx[k-1]!==i-1)ctx.moveTo(x(i),y(rows[i][j]));else ctx.lineTo(x(i),y(rows[i][j]))}
   ctx.strokeStyle=colors[j-1];ctx.lineWidth=2.6;ctx.setLineDash(j===2?[6,4]:[]);ctx.stroke();ctx.setLineDash([]);if(idx.length===1){ctx.beginPath();ctx.arc(x(idx[0]),y(rows[idx[0]][j]),3,0,Math.PI*2);ctx.fillStyle=colors[j-1];ctx.fill()}
  }
  if(active!==null&&rows[active]){const xx=x(active);ctx.setLineDash([3,4]);ctx.strokeStyle=colors[3];ctx.beginPath();ctx.moveTo(xx,top);ctx.lineTo(xx,base);ctx.stroke();ctx.setLineDash([]);for(let j=1;j<=colorsCount;j++){if(!Number.isFinite(rows[active][j]))continue;ctx.fillStyle=colors[j-1];ctx.beginPath();ctx.arc(xx,y(rows[active][j]),4,0,Math.PI*2);ctx.fill()}}
  ctx.fillStyle=colors[3];ctx.textAlign="left";ctx.fillText(rows[0][0],padL,h-4);ctx.textAlign="right";ctx.fillText(rows[rows.length-1][0],w-padR,h-4);
 }
 const pick=evt=>{if(!onPick)return;const b=cv.getBoundingClientRect(),left=b.width<360?34:44;onPick(Math.max(0,Math.min(rows.length-1,Math.round((evt.clientX-b.left-left)/(b.width-left-12)*(rows.length-1)))))};
 cv.addEventListener("pointerdown",pick);const obs=new ResizeObserver(draw);obs.observe(cv.parentElement);
 const obj={draw,set(i){active=i;draw()},dispose(){obs.disconnect();cv.removeEventListener("pointerdown",pick)}};charts.push(obj);draw();return obj;
}
function monthTable(rows,labels){return '<div class="tablewrap"><table><thead><tr>'+labels.map(t=>'<th scope="col">'+esc(t)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>i?'<td>'+esc(fmt(v,2))+'</td>':'<th scope="row">'+esc(v)+'</th>').join("")+'</tr>').join("")+'</tbody></table></div>'}
function historyPanel(m){
 const rows=m.rows.slice(-24);return panel("Published history",m.name+" demand",'<div class="chartmeta"><span class="legend"><i></i>Monthly energy · TWh</span><b id="point"></b></div>'+chartMarkup("history")+'<label class="sub" for="scrub">Explore a month</label><input id="scrub" class="slider" type="range" min="0" max="'+(rows.length-1)+'" value="'+(rows.length-1)+'"><div class="chartfoot"><button type="button" class="action" id="play" aria-pressed="false">Play history</button>'+link("Source and reporting period",m.source)+'</div><details><summary>Monthly readings table</summary>'+monthTable(rows,["Month","Demand (TWh)"])+'</details>');
}
function startHistory(m){const rows=m.rows.slice(-24),slider=by("scrub");if(!slider)return;let chart;
 function pick(i){slider.value=i;slider.setAttribute("aria-valuetext",month(rows[i][0])+" · "+fmt(rows[i][1])+" TWh");by("point").textContent=month(rows[i][0])+" · "+fmt(rows[i][1])+" TWh";if(chart)chart.set(i)}
 chart=drawChart("history",rows,1,rows.length-1,"TWh",i=>{stopReplay();pick(i)});pick(rows.length-1);slider.oninput=()=>{stopReplay();pick(+slider.value)};
 by("play").onclick=()=>{if(replay){stopReplay();return}if(+slider.value>=rows.length-1)pick(0);by("play").textContent="Pause history";by("play").setAttribute("aria-pressed","true");replay=setInterval(()=>{const i=+slider.value+1;if(i>=rows.length){stopReplay();return}pick(i)},state.motion?720:1450)};
}
const descriptions={operator:["⌁","Network operator","Inspect grid load, check reporting delays and set a demand watch."],analyst:["∿","Demand analyst","Compare markets, replay observations and evaluate the forecast."],developer:["{ }","API developer","Run example requests and download the underlying data."]};
function entries(){return head("Choose a workspace","")+ '<div class="entries">'+Object.entries(descriptions).map(([r,d])=>'<a class="entry" href="#'+r+'/'+state.code+'"><span class="tileicon" aria-hidden="true">'+d[0]+'</span><strong>'+d[1]+'</strong><span class="sub">'+d[2]+'</span><span class="arrow" aria-hidden="true">↗</span></a>').join("")+'</div>'}
function tiles(m){const [period,v]=m.rows.at(-1),lastYear=(+period.slice(0,4)-1)+period.slice(4),old=new Map(m.rows).get(lastYear);return '<div class="metrics">'+metric("Monthly demand",fmt(v),"TWh",month(period))+metric("Year-on-year change",old?((v-old>=0?"+":"")+fmt((v/old-1)*100,1)):"—","%",old?"Compared with "+month(lastYear):"Previous year unavailable")+metric("Next-month forecast",fmt(m.model.forecast),"TWh",month(m.model.next_month)+" · model estimate")+'</div>'}
function sources(m){return '<p class="sub">'+esc(m.precision)+' · '+m.rows.length+' reported months · '+esc(m.region)+'</p>'}
function home(m){by("body").innerHTML=entries()+head(m.name+" at a glance","Monthly national electricity demand")+tiles(m)+historyPanel(m)+sources(m);startHistory(m)}
function statusText(msg){by("notice").textContent=msg}
async function req(path,opts={}){const r=await fetch(path,opts);if(!r.ok)throw new Error("HTTP "+r.status);return r.json()}
async function getMarket(code){if(preview)return seed[code];if(caches.has(code))return caches.get(code);try{const d=await req("/api/v2/markets/"+code);if(!Array.isArray(d.rows)||!d.model)throw new Error("Unexpected response");caches.set(code,d);return d}catch(err){return {...seed[code],archiveFallback:true}}}
function feedLinks(){return [["IND","India"],["KOR","South Korea"],["GBR","Great Britain"]].filter(r=>r[0]!==state.code).map(r=>'<a href="#operator/'+r[0]+'">'+r[1]+'</a>').join(" · ")}
function operator(m){
 const feeds=feedOptions[m.code]||[],last=m.rows.at(-1);const threshold=read("limit."+m.code,"");
 const monitor=feeds.length?'<div class="tools"><label>Reporting area<select id="feed">'+options(feeds,read("feed."+m.code,feeds[0][0]))+'</select></label><button class="action" id="check">Refresh reading</button></div><div id="meter" aria-live="polite"></div>':'<p>Intraday observations are available in '+feedLinks()+'.</p><p class="muted">Use the monthly demand watch for '+esc(m.name)+'.</p>';
 const watcher='<p class="sub">Latest published month · '+month(last[0])+'</p><div class="readout">'+fmt(last[1])+' <span class="u">TWh</span></div><form class="tools" id="watchForm"><label>Notify here above (TWh)<input type="number" step="any" min="0.001" id="limit" value="'+esc(threshold)+'" placeholder="e.g. '+Math.ceil(last[1]*1.05)+'" required></label><button class="action">Save watch</button><button type="button" class="quiet" id="remove">Clear</button></form><p id="watchResult" class="sub" aria-live="polite"></p>';
 by("body").innerHTML='<div class="split">'+panel("Measured power · MW","Intraday load",monitor)+panel("Monthly energy · TWh",m.name+" demand watch",watcher)+'</div>'+historyPanel(m);startHistory(m);
 function showWatch(){const n=read("limit."+m.code,"");by("watchResult").textContent=n?((last[1]>Number(n)?"Above":"Within")+" your "+fmt(Number(n))+" TWh threshold in "+month(last[0])+"."):"Set a threshold to see an alert in this workspace."}
 by("watchForm").onsubmit=e=>{e.preventDefault();const n=+by("limit").value;if(n>0&&Number.isFinite(n)){save("limit."+m.code,n);showWatch()}};by("remove").onclick=()=>{save("limit."+m.code,"");by("limit").value="";showWatch()};showWatch();
 if(!feeds.length)return;
 const meter=by("meter"),select=by("feed");if(!select.value)select.selectedIndex=0;
 async function refresh(){
  const token=state.token,attempt=++feedAttempt,key=select.value;
  if(liveAbort)liveAbort.abort();liveAbort=new AbortController();meter.textContent=preview?"Local server required for fresh readings.":"Checking the provider…";
  const info={gujarat:["India Energy Atlas","https://www.energymap.in/developer/endpoints/grid"],maharashtra:["India Energy Atlas","https://www.energymap.in/developer/endpoints/grid"],korea:["Korea Power Exchange","https://new.kpx.or.kr/powerinfoSubmain.es?mid=a10404030000"],britain:["Elexon","https://bmrs.elexon.co.uk/system-demand"]}[key];
  if(preview){
   const captures={gujarat:["Archived state peak",29822,"15 Oct 2026","https://www.energymap.in/records"],maharashtra:["Archived state peak",33625,"12 Oct 2026","https://www.energymap.in/records"],korea:["Archived market reading",56959,"1 Dec 2026 · 04:20 KST",info[1]]};
   const cap=captures[key];
   meter.innerHTML=(cap?'<span class="status warning"><i></i>'+cap[0]+'</span><div class="readout">'+fmt(cap[1])+' <span class="u">MW</span></div><p class="sub">'+esc(cap[2])+' · '+link("Archive source",cap[3])+'</p>':'')+'<p class="muted">Open the downloaded app to fetch timestamped readings.</p>'+link(info[0],info[1]);return
  }
  try{const d=await req("/api/v2/feeds/"+key,{signal:liveAbort.signal});if(token!==state.token||attempt!==feedAttempt)return;const latest=d.rows.at(-1);
   meter.innerHTML='<span class="status '+(d.status==="recent"?"":"warning")+'"><i></i>'+esc(d.status)+'</span>'+(latest?'<div class="readout">'+fmt(latest[1])+' <span class="u">MW</span></div><p class="sub">Measured '+esc(new Date(latest[0]).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}))+' (your local time) · '+fmt(d.age_minutes,0)+' min ago</p>':'<p class="sub">Waiting for a timestamped measurement.</p>')+(d.issue?'<p class="sub">'+esc(d.issue)+'</p>':'')+'<p class="sub">'+d.interval_minutes+'-minute source interval · refreshes here every minute</p>'+link(d.provider,d.source);
  }catch(e){if(token===state.token&&attempt===feedAttempt)meter.innerHTML='<p class="muted">Feed unavailable. Try again or view the provider.</p>'+link(info[0],info[1])}
 }
 select.onchange=()=>{save("feed."+m.code,select.value);refresh()};by("check").onclick=refresh;refresh();if(!preview)poll=setInterval(()=>{if(!document.hidden)refresh()},60000)
}
function assistantPanel(){return panel("Data assistant","Ask the grid",'<form class="ask" id="ask"><label for="question" class="skip">Electricity question</label><input id="question" maxlength="400" required placeholder="What was peak demand?"><button class="primary">Ask</button></form><div class="shortcuts">'+["Latest demand","Peak demand","Next forecast","Model error"].map(q=>'<button class="chip" type="button" data-question="'+q+'">'+q+'</button>').join("")+'</div><div class="answer" id="answer" aria-live="polite"></div>')}
function offlineAnswer(m,q){q=q.toLowerCase();let answer;const model=m.model;
 if(/error|mae|accuracy/.test(q))answer="Model MAE: "+fmt(model.mae)+" TWh. Seasonal baseline MAE: "+fmt(model.baseline_mae)+" TWh across "+model.trials.length+" test months.";
 else if(/forecast|predict|next/.test(q))answer="Forecast for "+month(model.next_month)+": "+fmt(model.forecast)+" TWh.";
 else if(/peak|highest|maximum|latest|recent/.test(q)){const peak=/peak|highest|maximum/.test(q),r=peak?m.rows.reduce((a,b)=>b[1]>a[1]?b:a):m.rows.at(-1);answer=(peak?"Highest available month":"Latest published month")+": "+month(r[0])+" at "+fmt(r[1])+" TWh."}
 else answer="Ask for the latest demand, a peak, next-month forecast or model error.";
 return {answer,mode:"Archive data tools",source:m.source}
}
function bindAsk(m){
 const form=by("ask"),input=by("question"),area=by("answer");let call=0;
 async function submit(e){if(e)e.preventDefault();const q=input.value.trim();if(!q)return;const token=state.token,which=++call;area.textContent="Checking "+m.name+"…";
  try{const r=preview?offlineAnswer(m,q):await req("/api/v2/ask",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:m.code,question:q})});if(token!==state.token||which!==call)return;
   area.innerHTML='<b>'+esc(m.name)+'</b> · '+esc(r.answer)+'<p class="sub">'+esc(r.mode)+' · '+link("Source",r.source)+'</p>'
  }catch(err){if(which===call&&token===state.token)area.textContent="The analyst service is unavailable. Try the question again."}
 }
 form.onsubmit=submit;document.querySelectorAll("[data-question]").forEach(b=>b.onclick=()=>{input.value=b.dataset.question;submit()});
}
function analyst(m,rival){
 const both=chrono(m,rival).slice(-24),last=both.at(-1),mo=m.model;
 const compareControls='<div class="tools"><label>Compare with<select id="rival">'+options(marketList.filter(r=>r[0]!==m.code),rival.code)+'</select></label><div class="pillset"><button class="chip" id="absolute" aria-pressed="'+(!state.indexed)+'">TWh</button><button class="chip" id="index" aria-pressed="'+state.indexed+'">Index · start at 100</button></div></div>';
 const canIndex=last&&both[0][1]>0&&both[0][2]>0;
 const plot=state.indexed&&canIndex?both.map(r=>[r[0],r[1]/both[0][1]*100,r[2]/both[0][2]*100]):both;
 const labels='<div class="chartmeta"><div><span class="legend"><i></i>'+esc(m.name)+'</span><span class="legend alt"><i></i>'+esc(rival.name)+'</span></div><span class="unit">'+(state.indexed&&canIndex?"Index":"TWh")+'</span></div>';
 const comparison=last?labels+chartMarkup("comparison")+'<p class="sub">Latest shared month · '+month(last[0])+'. '+esc(m.name)+' used '+fmt(last[1])+' TWh and '+esc(rival.name)+' used '+fmt(last[2])+' TWh.</p><details><summary>Aligned monthly readings</summary>'+monthTable(both,["Month",m.name+" (TWh)",rival.name+" (TWh)"])+'</details>':'<p>No overlapping reporting months.</p>';
 const trials=mo.trials.map(t=>[t.month,t.actual,t.model,t.baseline]);const grade=mo.mae===null?"More history needed":mo.mae<mo.baseline_mae?"Model had the lower error":mo.mae>mo.baseline_mae?"Seasonal baseline had the lower error":"Equal average error";
 const evaluation='<div class="metrics">'+metric("Next month",fmt(mo.forecast),"TWh",month(mo.next_month))+metric("Model error",fmt(mo.mae),"TWh","Mean absolute error")+metric("Baseline error",fmt(mo.baseline_mae),"TWh","Same month last year")+'</div><p class="sub">'+grade+' over '+trials.length+' rolling test months. Each prediction used only earlier readings.</p><details><summary>Model and backtest observations</summary><p class="sub">A ridge regression adjusts last year’s same-month demand using the latest year-on-year change. The seasonal baseline repeats last year’s month.</p>'+monthTable(trials,["Month","Observed","Model","Baseline"])+'</details>';
 by("body").innerHTML=panel("Cross-market comparison",m.name+" and "+rival.name,compareControls+comparison)+panel("Forecast evaluation",m.name+" model lab",evaluation)+assistantPanel();
 by("rival").onchange=()=>{state.other=by("rival").value;render()};by("absolute").onclick=()=>{if(state.indexed){state.indexed=false;render()}};by("index").onclick=()=>{if(!state.indexed&&canIndex){state.indexed=true;render()}};by("index").disabled=!canIndex;
 if(last)drawChart("comparison",plot,2);bindAsk(m);
}
function downloadCsv(m){const txt="country,month,demand_twh\r\n"+m.rows.map(row=>[m.code,...row].join(",")).join("\r\n")+"\r\n";const url=URL.createObjectURL(new Blob([txt],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="gridpulse-"+m.code.toLowerCase()+".csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000)}
function developer(m){
 const other=m.code==="KOR"?"IND":"KOR";
 function targets(){return [["/api/v2/markets/"+m.code,"Country and forecast"],["/api/v2/compare?left="+m.code+"&right="+other,"Aligned comparison"],["/api/v2/about","Service and covered markets"]]}
 const menu='<div class="tools"><label>Endpoint<select id="endpoint">'+options(targets(),targets()[0][0])+'</select></label><button id="runApi" class="primary">Run GET</button><button id="csv" class="action">Download CSV</button></div><p class="sub" id="requestPath"></p><pre id="response" aria-live="polite">Select a request.</pre>';
 let info='<p class="sub">Monthly national demand in terawatt-hours. Source values can be revised between releases.</p>'+sources(m)+'<p>'+link("Ember monthly electricity data","https://ember-energy.org/data/monthly-electricity-data/")+' · '+link("Country table",seed[m.code].source)+' · '+link("CC BY 4.0","https://creativecommons.org/licenses/by/4.0/")+'</p><p class="sub">Ember data reformatted by World Power Monitor. Run “Refresh monthly data” in the download to extend the archive with the available CSV history.</p>';if(!preview)info+='<p><a href="/docs" target="_blank" rel="noopener">Open interactive API documentation ↗</a></p>';
 by("body").innerHTML='<div class="split">'+panel("Read-only endpoints","API explorer",menu)+panel("Dataset provenance",m.name+" data",info)+'</div>';
 let runID=0;async function run(){const token=state.token,id=++runID,path=by("endpoint").value;by("requestPath").textContent="GET "+path+(preview?" · archive preview":"");by("response").textContent="Loading…";
  try{let data;if(!preview)data=await req(path);else if(path.includes("/markets/"))data=m;else if(path.includes("/compare")){const rows=chrono(m,seed[other]);data={left:m.code,right:other,unit:"TWh",rows,latest_common:rows.at(-1)||null}}else data={service:"GridPulse Global",mode:"archive preview",markets:marketList.map(([code,name])=>({code,name}))};
   if(token!==state.token||id!==runID)return;const json=JSON.stringify(data,null,2);by("response").textContent=json.slice(0,6000)+(json.length>6000?"\n… Display limited to 6,000 characters. Download CSV for the country history.":"");
  }catch(err){if(token===state.token&&id===runID)by("response").textContent="Request failed. Check the server and run again."}
 }
 by("runApi").onclick=run;by("endpoint").onchange=run;by("csv").onclick=()=>downloadCsv(m);run();
}
function route(){
 const raw=location.hash.slice(1).split("/"),role=Object.hasOwn(roleNames,raw[0])?raw[0]:"home",saved=read("country","IND"),code=Object.hasOwn(seed,raw[1])?raw[1]:Object.hasOwn(seed,saved)?saved:"IND";
 state.role=role;state.code=code;save("country",code);render();
}
async function render(){
 const token=++state.token;clearWorkspace();const {role,code}=state;const [mode,title,intro]=headings[role];
 by("mode").textContent=mode;by("title").textContent=title;by("intro").textContent=intro;by("country").value=code;
 by("nav").innerHTML=Object.entries(roleNames).map(([r,n])=>'<a href="#'+r+'/'+code+'"'+(role===r?' aria-current="page"':'')+'>'+n+'</a>').join("");document.title="GridPulse · "+seed[code].name+" · "+roleNames[role];
 if(state.other===code)state.other=code==="KOR"?"IND":"KOR";
 const [m,rival]=await Promise.all([getMarket(code),role==="analyst"?getMarket(state.other):Promise.resolve(null)]);
 if(token!==state.token)return;state.market=m;state.rival=rival;
 if(role==="home")home(m);if(role==="operator")operator(m);if(role==="analyst")analyst(m,rival);if(role==="developer")developer(m);
 by("body").setAttribute("aria-busy","false");by("body").classList.remove("enter");void by("body").offsetWidth;by("body").classList.add("enter");
 if(m.archiveFallback||rival?.archiveFallback)statusText("Country service unavailable. Showing the bundled monthly archive.");
}
by("country").innerHTML=options(marketList,state.code);by("country").onchange=()=>{location.hash=state.role+"/"+by("country").value};
document.querySelector(".skip").onclick=e=>{e.preventDefault();by("content").focus()};by("theme").onclick=()=>{state.theme=state.theme==="dark"?"light":"dark";save("theme",state.theme);applyPrefs()};
by("motion").onclick=()=>{state.motion=!state.motion;save("motion",state.motion?"on":"off");if(!state.motion)stopReplay();applyPrefs()};
modeQuery.addEventListener?.("change",ev=>{if(ev.matches){state.motion=false;stopReplay();applyPrefs()}});
window.addEventListener("hashchange",route);window.addEventListener("resize",()=>{if(!state.motion)paintNetwork(1700)});document.addEventListener("visibilitychange",()=>{if(document.hidden)stopReplay();applyPrefs()});
if(!preview)req("/api/v2/about").then(a=>{by("classic").hidden=!a.classic}).catch(()=>{});
applyPrefs();route();
})();
