// BOLTZ Timer - Pause->Save + overlap charts
const CATEGORIES_DEFAULT = [
  { id: "boltz_ai", name: "BOLTZ AI", color: "#ffffff" },
  { id: "gmat", name: "GMAT", color: "#e5e5e5" },
  { id: "ops_academia", name: "OPERAÇÕES DA ACADEMIA", color: "#c9c9c9" },
  { id: "financas", name: "FINANÇAS", color: "#9a9a9a" },
  { id: "recolocacao", name: "RECOLOCAÇÃO", color: "#4a4a4a" }
];

const state = {
  categories: JSON.parse(localStorage.getItem("bt.categories")) || CATEGORIES_DEFAULT,
  hiddenCategories: JSON.parse(localStorage.getItem("bt.hidden")) || {},
  sessions: JSON.parse(localStorage.getItem("bt.sessions")) || [],
  active: null,
  reportView: "week"
};

function save() {
  localStorage.setItem("bt.categories", JSON.stringify(state.categories));
  localStorage.setItem("bt.hidden", JSON.stringify(state.hiddenCategories));
  localStorage.setItem("bt.sessions", JSON.stringify(state.sessions));
}

function qs(id){ return document.getElementById(id); }
function fmt(ms){
  const s = Math.floor(ms/1000);
  const hh = String(Math.floor(s/3600)).padStart(2,"0");
  const mm = String(Math.floor((s%3600)/60)).padStart(2,"0");
  const ss = String(s%60).padStart(2,"0");
  return `${hh}:${mm}:${ss}`;
}
function hours(ms){ return ms/3600000; }

function clamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
function durationOverlap(msStart, msEnd, winStart, winEnd){
  const s = clamp(msStart, winStart, winEnd);
  const e = clamp(msEnd, winStart, winEnd);
  return Math.max(0, e - s);
}
function dayStart(d){ const x=new Date(d); x.setHours(0,0,0,0); return x.getTime(); }
function dayEnd(d){ const x=new Date(d); x.setHours(23,59,59,999); return x.getTime(); }

function renderCategories() {
  const list = qs("category-list");
  list.innerHTML = "";
  state.categories.forEach(cat => {
    if(state.hiddenCategories[cat.id]) return;
    const div = document.createElement("button");
    div.className = "category";
    div.textContent = cat.name.toUpperCase();
    div.onclick = () => selectCategory(cat.id);
    if(state.active?.categoryId === cat.id) div.classList.add("active");
    list.appendChild(div);
  });

  const manage = qs("category-manage");
  manage.innerHTML = "";
  state.categories.forEach(cat=>{
    const row = document.createElement("div");
    row.className="row";
    const left = document.createElement("div");
    left.textContent = cat.name;
    const right = document.createElement("div");
    const chk = document.createElement("input");
    chk.type="checkbox";
    chk.checked = !state.hiddenCategories[cat.id];
    chk.onchange = ()=>{
      state.hiddenCategories[cat.id] = !chk.checked;
      save(); renderCategories(); renderReport();
    };
    right.appendChild(chk);
    row.appendChild(left); row.appendChild(right);
    manage.appendChild(row);
  });
}

function selectCategory(id){
  const cat = state.categories.find(c=>c.id===id);
  state.active = { categoryId:id, start:Date.now(), pausedAt:null };
  qs("current-activity").textContent = cat.name;
  qs("timer").textContent = "00:00:00";
  setSaveEnabled(false);
  renderCategories();
}

let tickHandle=null;
function startTimer(){
  if(!state.active){
    alert("Escolha uma categoria primeiro.");
    return;
  }
  if(tickHandle) return;
  if(state.active.pausedAt){
    const pausedDur = Date.now() - state.active.pausedAt;
    state.active.start += pausedDur;
    state.active.pausedAt = null;
  }
  setSaveEnabled(false);
  tickHandle = setInterval(()=>{
    const elapsed = Date.now() - state.active.start;
    qs("timer").textContent = fmt(elapsed);
  }, 200);
}
function pauseTimer(){
  if(!state.active || state.active.pausedAt) return;
  state.active.pausedAt = Date.now();
  clearInterval(tickHandle); tickHandle=null;
  setSaveEnabled(true);
}
function setSaveEnabled(enabled){
  const btn = qs("btn-save");
  if(!btn) return;
  btn.disabled = !enabled;
  btn.classList.toggle("secondary", !enabled);
}
function savePausedSession(){
  if(!state.active || !state.active.pausedAt){
    alert("Pause a sessão antes de salvar.");
    return;
  }
  const end = state.active.pausedAt;
  const duration = end - state.active.start;
  if(duration>1000){
    state.sessions.push({
      id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
      categoryId: state.active.categoryId,
      start: state.active.start,
      end: end,
      duration
    });
    save();
    renderToday();
    renderReport();
  }
  state.active=null;
  qs("current-activity").textContent = "—";
  qs("timer").textContent = "00:00:00";
  clearInterval(tickHandle); tickHandle=null;
  setSaveEnabled(false);
}

function renderToday(){
  const today = new Date(); today.setHours(0,0,0,0);
  const next = new Date(today); next.setDate(next.getDate()+1);
  const list = qs("today-sessions");
  list.innerHTML="";
  let total=0;
  state.sessions.filter(s=> s.start>=today.getTime() && s.start<next.getTime())
    .sort((a,b)=>a.start-b.start)
    .forEach(s=>{
      total += s.duration;
      const cat = state.categories.find(c=>c.id===s.categoryId);
      const row = document.createElement("div");
      row.className="row";
      const t1 = new Date(s.start), t2 = new Date(s.end);
      const hhmm = x=>`${String(x.getHours()).padStart(2,"0")}:${String(x.getMinutes()).padStart(2,"0")}`;
      row.innerHTML = `<div>${cat.name} • ${hhmm(t1)}–${hhmm(t2)}</div><div>${hours(s.duration).toFixed(2)}h</div>`;
      list.appendChild(row);
    });
  qs("today-total").textContent = `${hours(total).toFixed(2)}h`;
}

function renderHistory(){
  const from = qs("filter-from").value ? new Date(qs("filter-from").value) : null;
  const to = qs("filter-to").value ? new Date(qs("filter-to").value) : null;
  const list = qs("history-list");
  list.innerHTML="";
  let total=0;
  state.sessions
    .filter(s=>{
      if(from && s.start < from.getTime()) return false;
      if(to){ const end = new Date(to); end.setDate(end.getDate()+1); if(s.start >= end.getTime()) return false; }
      return true;
    })
    .sort((a,b)=>a.start-b.start)
    .forEach(s=>{
      total += s.duration;
      const cat = state.categories.find(c=>c.id===s.categoryId);
      const d = new Date(s.start);
      const dateFmt = `${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}/${d.getFullYear()}`;
      const hhmm = x=>`${String(x.getHours()).padStart(2,"0")}:${String(x.getMinutes()).padStart(2,"0")}`;
      const row = document.createElement("div");
      row.className="row";
      row.innerHTML = `<div>${dateFmt} • ${cat.name} • ${hhmm(new Date(s.start))}–${hhmm(new Date(s.end))}</div><div>${hours(s.duration).toFixed(2)}h</div>`;
      list.appendChild(row);
    });
  qs("range-total").textContent = `${hours(total).toFixed(2)}h`;
}

function exportCSV(){
  const rows = [["id","categoria","inicio_iso","fim_iso","duracao_h"]];
  state.sessions.forEach(s=>{
    const cat = state.categories.find(c=>c.id===s.categoryId);
    rows.push([s.id, cat.name, new Date(s.start).toISOString(), new Date(s.end).toISOString(), hours(s.duration).toFixed(3)]);
  });
  const csv = rows.map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], {type:"text/csv"});
  const url = URL.createObjectURL(blob);
  const a=document.createElement("a"); a.href=url; a.download="boltz_timer_export.csv"; a.click();
  URL.revokeObjectURL(url);
}

function renderReport(){
  const canvas = qs("canvas-report");
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0,0,canvas.width,canvas.height);

  const view = state.reportView;
  const now = new Date();
  let start, end;
  if(view==="day"){
    start = new Date(now); start.setHours(0,0,0,0);
    end = new Date(start); end.setDate(end.getDate()+1);
  }else{
    const day = now.getDay();
    const diffToMonday = (day===0?6:day-1);
    start = new Date(now); start.setHours(0,0,0,0); start.setDate(start.getDate()-diffToMonday);
    end = new Date(start); end.setDate(end.getDate()+7);
  }

  const days = [];
  for(let d = new Date(start); d < end; d.setDate(d.getDate()+1)){
    days.push(new Date(d));
  }

  const visibleCats = state.categories.filter(c=>!state.hiddenCategories[c.id]);

  const data = days.map(d=>{
    const dS = dayStart(d), dE = dayEnd(d);
    const byCat = {}; visibleCats.forEach(c=>byCat[c.id]=0);
    state.sessions.forEach(s=>{
      if(!byCat.hasOwnProperty(s.categoryId)) return;
      const overl = durationOverlap(s.start, s.end, dS, dE);
      if(overl>0) byCat[s.categoryId] += hours(overl);
    });
    return byCat;
  });

  const PAD = 60;
  const W = canvas.width - PAD*2;
  const H = canvas.height - PAD*2;
  ctx.strokeStyle = "rgba(255,255,255,.5)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(PAD, PAD); ctx.lineTo(PAD, PAD+H); ctx.lineTo(PAD+W, PAD+H); ctx.stroke();

  const totals = data.map(byCat=>Object.values(byCat).reduce((a,b)=>a+b,0));
  const maxHrs = Math.max(2, Math.ceil((Math.max(...totals, 0))/1)*1 + 1);
  const yTicks = Math.min(8, maxHrs);
  ctx.font = "24px system-ui";
  ctx.fillStyle = "#ffffff";
  for(let i=0;i<=yTicks;i++){
    const y = PAD+H - (H*(i/yTicks));
    ctx.globalAlpha = .3; ctx.beginPath(); ctx.moveTo(PAD,y); ctx.lineTo(PAD+W,y); ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillText(String(Math.round(maxHrs*(i/yTicks))), 16, y+6);
  }

  const barW = W / days.length * 0.72;
  days.forEach((d, idx)=>{
    let x = PAD + (W/days.length)*idx + ((W/days.length)-barW)/2;
    let y = PAD+H;
    visibleCats.forEach(cat=>{
      const h = (data[idx][cat.id] / maxHrs) * H;
      if(h<=0) return;
      ctx.fillStyle = cat.color;
      ctx.fillRect(x, y-h, barW, h);
      y -= h;
    });
    const labels = ["D","S","T","Q","Q","S","S"];
    const weekday = labels[d.getDay()];
    ctx.fillStyle="#ffffff"; ctx.globalAlpha = .9;
    ctx.textAlign="center"; ctx.fillText(weekday, x+barW/2, PAD+H+28);
    ctx.globalAlpha=1;
  });

  const legend = qs("legend");
  legend.innerHTML = "";
  visibleCats.forEach(cat=>{
    const el = document.createElement("div");
    el.className="chip";
    const box = document.createElement("div");
    box.className="box"; box.style.background = cat.color;
    const name = document.createElement("div");
    name.textContent = cat.name;
    el.appendChild(box); el.appendChild(name);
    legend.appendChild(el);
  });

  updateGoalsProgress();
}

function updateGoalsProgress(){
  const daily = parseFloat(localStorage.getItem("bt.goal.daily") || "0");
  const weekly = parseFloat(localStorage.getItem("bt.goal.weekly") || "0");
  const todayHours = totalHoursInRange(new Date(new Date().setHours(0,0,0,0)), new Date(new Date().setHours(23,59,59,999)));
  const weekStart = (d=>{ const x=new Date(d); const wd=x.getDay(); const diff=(wd===0?6:wd-1); x.setHours(0,0,0,0); x.setDate(x.getDate()-diff); return x; })(new Date());
  const weekEnd = new Date(weekStart); weekEnd.setDate(weekEnd.getDate()+6); weekEnd.setHours(23,59,59,999);
  const weekHours = totalHoursInRange(weekStart, weekEnd);
  qs("goal-progress").textContent = `Hoje: ${todayHours.toFixed(2)}h / meta ${daily||0}h • Semana: ${weekHours.toFixed(2)}h / meta ${weekly||0}h`;
}

function totalHoursInRange(a,b){
  const A=a.getTime(), B=b.getTime();
  let acc=0;
  state.sessions.forEach(s=>{
    acc += hours(durationOverlap(s.start, s.end, A, B));
  });
  return acc;
}

document.querySelectorAll(".tab").forEach(t=>{
  t.onclick = ()=>{
    document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
    t.classList.add("active");
    const screen = t.dataset.screen;
    document.querySelectorAll("main section").forEach(s=>s.style.display="none");
    document.getElementById(`screen-${screen}`).style.display="block";
    if(screen==="report") renderReport();
    if(screen==="history") renderHistory();
  };
});

document.getElementById("btn-start").onclick = startTimer;
document.getElementById("btn-pause").onclick = pauseTimer;
document.getElementById("btn-save").onclick = savePausedSession;
document.getElementById("view-day").onclick = ()=>{ state.reportView="day"; renderReport(); };
document.getElementById("view-week").onclick = ()=>{ state.reportView="week"; renderReport(); };
document.getElementById("apply-filter").onclick = renderHistory;
document.getElementById("export-csv").onclick = exportCSV;

document.getElementById("goal-daily").value = localStorage.getItem("bt.goal.daily") || "";
document.getElementById("goal-weekly").value = localStorage.getItem("bt.goal.weekly") || "";
document.getElementById("goal-daily").onchange = ()=>{ localStorage.setItem("bt.goal.daily", document.getElementById("goal-daily").value||"0"); updateGoalsProgress(); };
document.getElementById("goal-weekly").onchange = ()=>{ localStorage.setItem("bt.goal.weekly", document.getElementById("goal-weekly").value||"0"); updateGoalsProgress(); };

renderCategories();
renderToday();
renderReport();

if("serviceWorker" in navigator){
  window.addEventListener("load", ()=>{
    navigator.serviceWorker.register("sw.js");
  });
}
