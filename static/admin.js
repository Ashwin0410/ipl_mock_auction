let PLAYERS = {};
let ORDERED = [];
let S = null;
let TIMER = {phase: null, deadline: null, pace: "normal"};
let skew = 0;
let mode = "sets";
let requestIds = [];
let ROSTER = {};
let dataTeam = null;

function fmt(lakh) {
  if (lakh == null) return "";
  if (lakh >= 100) return "₹" + (lakh / 100).toFixed(2) + " Cr";
  return "₹" + lakh + " L";
}

async function boot() {
  const r = await fetch("/api/players");
  ORDERED = await r.json();
  ORDERED.forEach(p => PLAYERS[p.id] = p);
  connect();
  loadRoster();
  setInterval(updatePhase, 300);
  setInterval(renderTeams, 1000);
  setInterval(loadRoster, 15000);
}

async function loadRoster() {
  try {
    const r = await fetch("/api/roster/" + window.CODE);
    if (r.ok) { ROSTER = await r.json(); renderTeams(); }
  } catch (e) {}
}

function connect() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(proto + "://" + location.host + "/ws");
  ws.onmessage = e => {
    const d = JSON.parse(e.data);
    S = d.state;
    TIMER = d.timer;
    skew = d.now - Date.now() / 1000;
    render();
    renderTeams();
  };
  ws.onclose = () => setTimeout(connect, 1500);
}

function remaining() {
  if (!TIMER.deadline) return null;
  return Math.max(0, TIMER.deadline - (Date.now() / 1000 + skew));
}

async function loadRequests() {
  const r = await fetch("/api/queue");
  const d = await r.json();
  requestIds = d.requests;
  mode = "requests";
  renderQueue();
}

function renderQueue() {
  if (!S) return;
  if (mode === "data") { renderData(); return; }
  const q = document.getElementById("q").value.toLowerCase();
  const done = new Set(S.done_ids);
  let pool;
  if (mode === "requests") pool = requestIds.map(id => PLAYERS[id]).filter(Boolean);
  else if (mode === "unsold") pool = S.unsold.map(id => PLAYERS[id]).filter(Boolean);
  else pool = ORDERED.filter(p => !done.has(p.id));
  if (q.length >= 2) pool = ORDERED.filter(p => p.name.toLowerCase().includes(q));
  const current = S.lot ? S.lot.player_id : null;
  document.getElementById("queue").innerHTML = pool.slice(0, 25).map(p => `
    <div class="qrow ${p.id === current ? "current" : ""}" onclick="openLot(${p.id})">
      <span>
        <span style="font-weight: 600; font-size: 13px">${p.name}</span>
        <span class="lbl" style="font-size: 9px"> ${p.set_code}${p.overseas ? " · OS" : ""}${done.has(p.id) ? " · done" : ""}</span>
      </span>
      <span class="num" style="font-size: 11px; color: rgba(255,246,220,0.55)">${fmt(p.base_price_lakh)}</span>
    </div>`).join("");
  document.getElementById("remaining").textContent =
    (S.sold_count + " SOLD · " + S.unsold_count + " UNSOLD · " + S.remaining + " LEFT").toUpperCase();
}

function render() {
  if (!S) return;
  renderQueue();
  document.querySelector("#pausebtn span").textContent = S.paused ? "RESUME" : "PAUSE";
  document.querySelector("#pacebtn span").textContent = "PACE: " + (TIMER.pace || "normal").toUpperCase();

  const lot = S.lot;
  const panel = document.getElementById("lotpanel");
  const soldbtn = document.querySelector("#soldbtn span");
  if (!lot) {
    panel.innerHTML = `<span class="lbl">No lot open</span>
      <div style="font-size: 13px; color: rgba(255,246,220,0.6); margin-top: 6px">Pick a player from the queue to start.</div>`;
    document.getElementById("bidlog").innerHTML = "";
    soldbtn.textContent = "SOLD";
    return;
  }
  const p = lot.player;
  const leader = lot.leader ? S.teams[lot.leader] : null;
  const rem = remaining();
  const labels = {calling: "ANY TAKERS · OPENING BID WANTED", decision: "DECISION WINDOW",
                  window: "LAST CALL · ANY TEAM", hammer: "GOING ONCE, GOING TWICE · HAMMER READY",
                  nobid: "NO BIDS · UNSOLD READY"};
  let plabel = labels[TIMER.phase] || "";
  if (lot.status === "sold") plabel = "SOLD";
  if (lot.status === "unsold") plabel = "UNSOLD";
  const counting = rem != null && ["calling", "decision", "window"].includes(TIMER.phase);
  const timerBlock = plabel ? `
    <div style="margin-top: 12px; display: flex; align-items: center; gap: 14px">
      <span class="lbl" id="aphase" style="color: #FF9E4D; letter-spacing: 2px; flex: none">${plabel}</span>
      <span class="bc num" id="acount" style="font-weight: 800; font-size: 34px; line-height: 1; color: #FF8A2A; min-width: 44px; text-align: center">${counting ? Math.ceil(rem) : ""}</span>
      <div class="meter" style="flex: 1; height: 5px"><div id="abar" style="width: ${counting ? (rem / phaseTotal()) * 100 : 0}%; background: linear-gradient(90deg, #FF8A2A, #FFB03B); transition: none"></div></div>
    </div>` : "";
  panel.innerHTML = `
    <div style="display: flex; justify-content: space-between; align-items: center">
      <div style="display: flex; align-items: center; gap: 14px">
        <div class="badge" style="width: 50px; height: 50px; background: var(--bg1); border: 2px solid var(--acc); color: var(--acc); font-size: 16px">
          ${p.name.split(" ").map(w => w[0]).slice(0, 2).join("")}</div>
        <div>
          <div class="bc it" style="font-weight: 800; font-size: 26px">${p.name.toUpperCase()}</div>
          <div class="lbl" style="font-size: 9px">${p.country} · ${p.role} · ${p.status} · BASE ${fmt(p.base_price_lakh)} · SET ${p.set_code}</div>
        </div>
      </div>
      <div style="text-align: right">
        <div class="lbl" style="color: var(--acc)">Current bid</div>
        <div style="display: flex; align-items: center; gap: 10px; justify-content: flex-end">
          <span class="bc num" style="font-weight: 800; font-size: 38px; color: var(--acc)">${lot.price ? fmt(lot.price) : "opens " + fmt(lot.base)}</span>
          ${leader ? `<span class="slash" style="background: ${leader.color}; padding: 5px 12px"><span class="bc" style="font-weight: 800; font-size: 13px; color: ${leader.text_on_color}">${leader.code}</span></span>` : ""}
        </div>
        ${(lot.out && lot.out.length) ? `<div class="lbl" style="font-size: 9px; color: rgba(255,246,220,0.45); margin-top: 2px">OUT: ${lot.out.join(" · ")}</div>` : ""}
      </div>
    </div>${timerBlock}`;
  document.getElementById("bidlog").innerHTML = (lot.bids || []).slice().reverse().map(b => {
    const t = S.teams[b.team];
    return `<div style="display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px solid rgba(255,246,220,0.06)">
      <span style="font-size: 13px"><b style="color:${t.color}">${b.team}</b> raised to <b class="num" style="color: var(--acc)">${fmt(b.price)}</b></span></div>`;
  }).join("") || `<div class="lbl" style="font-size: 9px">No bids yet</div>`;
  soldbtn.textContent = leader ? "SOLD TO " + leader.code : "SOLD";
}

function phaseTotal() {
  const fast = TIMER.pace === "fast";
  if (TIMER.phase === "decision") return fast ? 12 : 30;
  if (TIMER.phase === "window") return fast ? 8 : 15;
  if (TIMER.phase === "calling") return fast ? 8 : 15;
  return 1;
}

function updatePhase() {
  if (!TIMER.phase || !TIMER.deadline) return;
  const count = document.getElementById("acount");
  const bar = document.getElementById("abar");
  const rem = remaining();
  if (!count || rem == null) return;
  count.textContent = Math.ceil(rem);
  if (bar) bar.style.width = Math.max(0, (rem / phaseTotal()) * 100) + "%";
}

function renderTeams() {
  if (!S) return;
  const box = document.getElementById("teams");
  box.innerHTML = Object.values(S.teams).sort((a, b) => b.purse_lakh - a.purse_lakh).map(t => `
    <div style="display: flex; align-items: center; gap: 10px; padding: 7px 0; border-bottom: 1px solid rgba(255,246,220,0.06)">
      <span style="width: 10px; height: 10px; background: ${t.color}; transform: skewX(-12deg); display: inline-block; flex: none"></span>
      <span style="width: 108px; overflow: hidden">
        <span class="bc" style="font-weight: 700; font-size: 14px; display: block">${t.code}</span>
        <span class="lbl" style="font-size: 8px; display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">${ROSTER[t.code] || "no owner yet"}</span>
      </span>
      <span class="num" style="font-size: 13px; font-weight: 700; color: var(--acc); margin-left: auto; cursor: pointer" onclick="editPurse('${t.code}', ${t.purse_lakh})">${fmt(t.purse_lakh)}</span>
      <span class="lbl" style="font-size: 9px; width: 60px; text-align: right">${t.slots_left} · OS ${t.overseas_slots_left}</span>
    </div>`).join("");
}

function renderData() {
  const box = document.getElementById("queue");
  box.innerHTML = `<div class="lbl" style="padding: 6px 0; font-size: 8px; color: rgba(255,246,220,0.4)">SQUAD EDITOR · USE BEFORE THE AUCTION STARTS</div>` +
    Object.values(S.teams).map(t => {
      const open = dataTeam === t.code;
      let rows = "";
      if (open) {
        rows = t.retained.map((p, i) => `
          <div style="display: flex; align-items: center; gap: 8px; padding: 5px 0 5px 16px; border-bottom: 1px solid rgba(255,246,220,0.05)">
            <span style="font-size: 12px; flex: 1">${p.name}</span>
            <span class="lbl" style="font-size: 8px; cursor: pointer; ${p.role ? "" : "color: #FF8A7A"}" onclick="setRole('${t.code}', ${i})">${p.role || "SET ROLE"}</span>
            ${p.overseas ? '<span class="lbl" style="font-size: 8px">OS</span>' : ""}
            <span style="cursor: pointer; color: var(--acc); font-size: 10px; font-weight: 700" onclick="movePlayer('${t.code}', ${i})">MOVE</span>
            <span style="cursor: pointer; color: #FF8A7A; font-size: 10px; font-weight: 700" onclick="removePlayer('${t.code}', ${i})">X</span>
          </div>`).join("") +
          `<div class="lbl" style="padding: 7px 16px; cursor: pointer; color: var(--acc)" onclick="addPlayer('${t.code}')">+ ADD PLAYER</div>`;
      }
      return `<div class="qrow ${open ? "current" : ""}" onclick="dataTeam = dataTeam === '${t.code}' ? null : '${t.code}'; renderData()">
        <span style="font-weight: 700; font-size: 13px">${t.code}</span>
        <span class="lbl" style="font-size: 9px">${t.retained.length} retained · ${t.slots_left} slots · OS ${t.overseas_slots_left}</span>
      </div>${rows}`;
    }).join("");
  document.getElementById("remaining").textContent =
    (S.sold_count + " SOLD · " + S.unsold_count + " UNSOLD · " + S.remaining + " LEFT").toUpperCase();
}

function retainedName(team, i) {
  const p = S.teams[team].retained[i];
  return p ? p.name : null;
}

function removePlayer(team, i) {
  const name = retainedName(team, i);
  if (!name) return;
  if (confirm("Remove " + name + " from " + team + "? Their slots will be recounted.")) {
    act("squad_remove", {team, name});
  }
}

function movePlayer(team, i) {
  const name = retainedName(team, i);
  if (!name) return;
  const to = prompt("Move " + name + " from " + team + " to which team? (CSK MI RCB KKR RR SRH PBKS DC LSG GT)");
  if (!to) return;
  act("squad_move", {team, name, to: to.trim().toUpperCase()});
}

function setRole(team, i) {
  const name = retainedName(team, i);
  if (!name) return;
  const role = prompt("Role for " + name + ": BAT, AR, WK or BOWL");
  if (!role) return;
  act("squad_role", {team, name, role: role.trim().toUpperCase()});
}

function addPlayer(team) {
  const name = prompt("Player name to add to " + team);
  if (!name) return;
  const role = prompt("Role: BAT, AR, WK or BOWL");
  if (!role) return;
  const os = confirm("Overseas player? OK = yes, Cancel = no");
  act("squad_add", {team, name: name.trim(), role: role.trim().toUpperCase(), overseas: os});
}

function openLot(pid) {
  const p = PLAYERS[pid];
  if (S && S.done_ids.includes(pid)) {
    if (!confirm(p.name + " is already done. Re-open anyway?")) return;
  }
  if (S && S.lot && ["open", "decision", "window"].includes(S.lot.status)) {
    if (!confirm("A lot is live. Open " + p.name + " instead?")) return;
  }
  act("open", {player_id: pid});
}

async function act(action, extra) {
  const body = Object.assign({code: window.CODE, action}, extra || {});
  const r = await fetch("/api/action", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)});
  if (!r.ok) {
    const d = await r.json();
    alert(d.error || "failed");
  }
}

function togglePace() {
  const next = TIMER.pace === "fast" ? "normal" : "fast";
  act("pace", {mode: next});
}

function togglePause() {
  act(S && S.paused ? "resume" : "pause");
}

function editPurse(team, current) {
  const v = prompt("New purse for " + team + " in lakh (current " + current + ")", current);
  if (v && !isNaN(parseInt(v))) act("set_purse", {team, purse_lakh: parseInt(v)});
}

boot();
