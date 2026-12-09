let PLAYERS = {};
let S = null;
let TIMER = {phase: null, deadline: null};
let skew = 0;
let picked = [];
let prevPrice = null;
let prevLeader = null;
let prevStatus = null;
let prevLotPid = null;
let factIdx = 0;
let THEME = null;
let AC = null;

function fmt(lakh) {
  if (lakh == null) return "";
  if (lakh >= 100) return "₹" + (lakh / 100).toFixed(2) + " Cr";
  return "₹" + lakh + " L";
}
function fmtCaps(lakh) { return fmt(lakh).toUpperCase(); }

function snd() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  if (AC && AC.state === "suspended") AC.resume();
  return AC;
}
function tickSound() {
  const a = snd(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = "square"; o.frequency.value = 1500;
  g.gain.setValueAtTime(0.06, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.06);
  o.connect(g); g.connect(a.destination);
  o.start(); o.stop(a.currentTime + 0.07);
}
function winSound() {
  const a = snd(); if (!a) return;
  [[660, 0], [880, 0.12], [1100, 0.24]].forEach(([f, d]) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = "sine"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, a.currentTime + d);
    g.gain.exponentialRampToValueAtTime(0.12, a.currentTime + d + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + d + 0.5);
    o.connect(g); g.connect(a.destination);
    o.start(a.currentTime + d); o.stop(a.currentTime + d + 0.55);
  });
}
function buzz(p) { if (navigator.vibrate) navigator.vibrate(p); }

async function boot() {
  THEME = applyTheme(window.TEAM);
  document.getElementById("ghost").textContent = window.TEAM;
  const b = document.getElementById("badge");
  b.textContent = window.TEAM;
  b.style.background = "radial-gradient(circle at 30% 25%, " + THEME.acc + ", " + THEME.acc2 + " 75%)";
  b.style.color = THEME.badgeBg;
  const cb = document.getElementById("cardbtntext");
  if (cb) cb.style.color = THEME.badgeBg;
  b.style.boxShadow = "0 0 22px " + THEME.acc + "66";
  const r = await fetch("/api/players");
  (await r.json()).forEach(p => PLAYERS[p.id] = p);
  gateInit();
  connect();
  setInterval(rotateFact, 4500);
  setInterval(() => { if (TIMER.phase && TIMER.deadline) renderTimer(); }, 300);
}

function gateInit() {
  if (window.OWNER) {
    document.getElementById("subline").textContent = "Franchise owner · " + window.OWNER;
    return;
  }
  document.getElementById("gatebtntext").style.color = THEME.badgeBg;
  document.getElementById("namegate").style.display = "flex";
  document.getElementById("nameinput").addEventListener("keydown", e => { if (e.key === "Enter") submitName(); });
}

async function submitName() {
  const v = document.getElementById("nameinput").value.trim();
  if (!v) { document.getElementById("gatemsg").textContent = "TYPE YOUR NAME FIRST"; return; }
  const r = await fetch("/api/register", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({code: window.CODE, name: v})});
  if (r.ok) {
    window.OWNER = v;
    document.getElementById("subline").textContent = "Franchise owner · " + v;
    document.getElementById("namegate").style.display = "none";
    snd();
  } else {
    document.getElementById("gatemsg").textContent = "COULD NOT REGISTER · TRY AGAIN";
  }
}

function connect() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(proto + "://" + location.host + "/ws");
  ws.onopen = () => ws.send(JSON.stringify({hello: window.CODE}));
  ws.onmessage = e => {
    const d = JSON.parse(e.data);
    const old = S;
    S = d.state; TIMER = d.timer;
    skew = d.now - Date.now() / 1000;
    react(old);
    render();
  };
  ws.onclose = () => setTimeout(connect, 1500);
}

function remaining() {
  if (!TIMER.deadline) return null;
  return Math.max(0, TIMER.deadline - (Date.now() / 1000 + skew));
}

function react(old) {
  const lot = S.lot;
  if (!lot) { prevStatus = null; prevLeader = null; prevPrice = null; prevLotPid = null; return; }
  const newLot = lot.player_id !== prevLotPid;
  if (lot.price !== prevPrice && lot.price != null && !newLot) {
    tickSound();
    if (prevLeader === window.TEAM && lot.leader !== window.TEAM) {
      document.getElementById("world").classList.remove("flashred", "shake");
      void document.getElementById("world").offsetWidth;
      document.getElementById("world").classList.add("flashred", "shake");
      buzz([15, 40, 15]);
    } else if (lot.leader === window.TEAM) {
      buzz(25);
    }
  }
  if (lot.status === "sold" && prevStatus !== "sold") {
    if (lot.leader === window.TEAM) { winSound(); buzz([40, 60, 40, 60, 120]); showWin(lot); }
    else showMiss(lot, "SOLD TO " + lot.leader);
  }
  if (lot.status === "unsold" && prevStatus !== "unsold") showMiss(lot, "UNSOLD");
  prevPrice = lot.price; prevLeader = lot.leader; prevStatus = lot.status; prevLotPid = lot.player_id;
}

function showWin(lot) {
  const p = lot.player;
  const m = document.getElementById("moment");
  const bits = [THEME.acc, "#FFFFFF", THEME.acc2, "#E8650A"];
  const confetti = Array.from({length: 14}, (_, i) =>
    `<span class="confetti" style="left:${4 + i * 7}%;background:${bits[i % 4]};animation-delay:${(i % 5) * 0.12}s"></span>`).join("");
  m.innerHTML = `<div class="fullmoment" style="background: radial-gradient(120% 80% at 50% 35%, ${THEME.acc} 0%, ${THEME.acc2} 60%, ${THEME.bg2} 130%); color: ${THEME.badgeBg}">
    ${confetti}
    <div class="slash" style="background: rgba(0,0,0,0.78); padding: 6px 18px"><span class="lbl" style="color: ${THEME.acc}">Sold</span></div>
    <div class="bc it" style="font-weight: 800; font-size: 66px; line-height: 0.95">HE'S<br>YOURS.</div>
    <div class="bc it" style="font-weight: 800; font-size: 38px; margin-top: 8px">${p.name.toUpperCase()}</div>
    <div class="bc num" style="font-weight: 800; font-size: 62px">${fmtCaps(lot.price)}</div>
  </div>`;
  m.style.display = "block";
  setTimeout(() => { m.style.display = "none"; }, 4200);
}

function showMiss(lot, label) {
  const m = document.getElementById("moment");
  m.innerHTML = `<div class="toast"><span>${lot.player.name} · ${label}${lot.price ? " · " + fmt(lot.price) : ""}</span></div>`;
  m.style.display = "block";
  setTimeout(() => { m.style.display = "none"; }, 3000);
}

function render() {
  if (!S) return;
  const me = S.teams[window.TEAM];
  document.getElementById("teamname").textContent = me.name.toUpperCase();
  const startPurse = me.purse_lakh + me.bought.reduce((a, b) => a + b.price_lakh, 0);
  document.getElementById("purse").textContent = fmtCaps(me.purse_lakh);
  document.getElementById("pursebar").style.width = Math.max(2, (me.purse_lakh / 4745) * 100) + "%";
  document.getElementById("slots").textContent = me.slots_left;
  document.getElementById("spent").textContent = fmt(startPurse - me.purse_lakh);
  const osEl = document.getElementById("osleft");
  osEl.textContent = me.overseas_slots_left;
  osEl.style.color = me.overseas_slots_left <= 1 ? "var(--warn2)" : "var(--tx)";

  const lot = S.lot;
  const live = lot && ["open", "decision", "window"].includes(lot.status);
  document.getElementById("battle").style.display = live ? "flex" : "none";
  document.getElementById("warroom").style.display = live ? "none" : "flex";
  if (live) renderBattle(me, lot);
  else renderWarRoom(me);
}

function statCell(label, value) {
  if (value == null || value === "") return "";
  return `<span class="slash soft" style="padding: 4px 10px"><span class="lbl" style="font-size: 8px; color: rgba(255,255,255,0.45)">${label}</span>
    <span style="font-size: 11px; font-weight: 700; color: var(--tx); margin-left: 5px">${value}</span></span>`;
}

function shortBowl(b) {
  if (!b) return null;
  return b.replace("RIGHT ARM", "RA").replace("LEFT ARM", "LA").replace("Orthodox", "orth.");
}

function renderStatSheet(p) {
  const full = PLAYERS[p.id] || p;
  const caps = [full.test_caps ? full.test_caps + " TEST" : null,
                full.odi_caps ? full.odi_caps + " ODI" : null,
                full.t20_caps ? full.t20_caps + " T20I" : null].filter(Boolean).join(" · ");
  let cells = "";
  cells += statCell("AGE", full.age);
  cells += statCell("BAT", full.bat);
  cells += statCell("BOWL", shortBowl(full.bowl));
  cells += statCell("CAPS", caps || (full.status === "Uncapped" ? "UNCAPPED" : null));
  cells += statCell("IPL", full.ipl_matches != null ? full.ipl_matches + " MATCHES" : null);
  cells += statCell("2026", full.team_2026 ? full.team_2026 + (full.ipl_2026_matches ? " · " + full.ipl_2026_matches + " GAMES" : "") : "NOT IN IPL 2026");
  if (full.career) {
    if (full.career.runs) cells += statCell("IPL RUNS", full.career.runs + (full.career.sr ? " · SR " + full.career.sr : ""));
    if (full.career.wkts) cells += statCell("IPL WKTS", full.career.wkts + (full.career.econ ? " · ECON " + full.career.econ : ""));
  }
  document.getElementById("statsheet").innerHTML = cells;
}

function renderBattle(me, lot) {
  const p = lot.player;
  document.getElementById("pname").innerHTML = p.name.toUpperCase();
  document.getElementById("pmeta").textContent =
    (p.country + " · " + p.role + " · BASE " + fmt(p.base_price_lakh)).toUpperCase();
  renderStatSheet(p);
  document.getElementById("price").textContent = lot.price ? fmtCaps(lot.price) : fmtCaps(lot.base);

  const outs = lot.out || [];
  const youOut = outs.includes(window.TEAM);

  const ls = document.getElementById("leaderslash");
  let lsHtml;
  if (!lot.leader) {
    lsHtml = `<span class="lbl">Opening price · no bids yet</span>`;
  } else {
    const lt = S.teams[lot.leader];
    const mine = lot.leader === window.TEAM;
    lsHtml = `<span class="slash" style="background: linear-gradient(90deg, ${lt.color}, ${lt.color}CC); padding: 6px 18px; box-shadow: 0 0 24px ${lt.color}80">
      <span class="bc" style="font-weight: 800; font-size: 15px; letter-spacing: 2px; color: ${lt.text_on_color}">${mine ? "YOU LEAD" : lot.leader + " LEAD"}</span></span>`;
  }
  if (outs.length) {
    lsHtml += `<div style="margin-top: 9px; display: flex; gap: 6px; justify-content: center; flex-wrap: wrap">` +
      outs.map(c => c === window.TEAM
        ? `<span class="slash warn" style="padding: 3px 11px"><span class="lbl" style="font-size: 8px; color: var(--warn2)">YOU'RE OUT</span></span>`
        : `<span class="slash soft" style="padding: 3px 11px"><span class="lbl" style="font-size: 8px; color: rgba(255,255,255,0.4)">${c} OUT</span></span>`).join("") +
      `</div>`;
  }
  ls.innerHTML = lsHtml;
  renderTimer();

  const paddle = document.getElementById("paddle");
  const np = lot.next_price;
  document.getElementById("paddleprice").textContent = fmtCaps(np);
  const youLead = lot.leader === window.TEAM;
  const osBlock = p.overseas && me.overseas_slots_left <= 0;
  const slotBlock = me.slots_left <= 0;
  const canAfford = np <= me.max_bid_lakh;
  const dead = youLead || osBlock || slotBlock || !canAfford || S.paused;
  paddle.classList.toggle("dead", dead);
  paddle.classList.toggle("urge", !dead && !youOut && ["decision", "window"].includes(lot.status));
  paddle.style.opacity = (!dead && youOut) ? 0.55 : "";
  const left = me.purse_lakh - np;
  const slotsAfter = Math.max(1, me.slots_left - 1);
  document.getElementById("headroom").textContent =
    S.paused ? "AUCTION PAUSED" :
    youLead ? "YOU HOLD THE HIGHEST BID" :
    slotBlock ? "NO SQUAD SLOTS LEFT" :
    osBlock ? "NO OVERSEAS SLOTS LEFT" :
    !canAfford ? "BEYOND YOUR SAFE MAX OF " + fmtCaps(me.max_bid_lakh) :
    youOut ? "YOU'VE LEFT THIS LOT · TAP THE PADDLE TO JUMP BACK IN" :
    "IF YOU WIN · " + fmtCaps(left) + " LEFT · " + fmtCaps(Math.floor(left / slotsAfter)) + " PER SLOT";
  document.getElementById("leavebtn").style.display = (!youLead && lot.price && !youOut) ? "inline-block" : "none";
}

function phaseTotal() {
  const fast = TIMER.pace === "fast";
  if (TIMER.phase === "decision") return fast ? 12 : 30;
  if (TIMER.phase === "window") return fast ? 8 : 15;
  if (TIMER.phase === "calling") return fast ? 8 : 15;
  return 1;
}

function renderTimer() {
  const z = document.getElementById("timerzone");
  const rem = remaining();
  if (TIMER.phase === "calling" && rem != null) {
    z.innerHTML = `<div class="lbl" style="color: var(--warn2)">ANY TAKERS? · OPENING BID WANTED</div>
      <div class="bc num" style="font-weight: 800; font-size: 40px; color: var(--warn); line-height: 1">${Math.ceil(rem)}</div>
      <div class="meter" style="width: 200px; margin: 6px auto 0"><div style="width:${(rem/phaseTotal())*100}%; background: linear-gradient(90deg, var(--warn), var(--warn2)); transition: none"></div></div>`;
  } else if (TIMER.phase === "decision" && rem != null) {
    z.innerHTML = `<div class="lbl" style="color: var(--warn2)">DECISION WINDOW</div>
      <div class="bc num" style="font-weight: 800; font-size: 40px; color: var(--warn); line-height: 1">${Math.ceil(rem)}</div>
      <div class="meter" style="width: 200px; margin: 6px auto 0"><div style="width:${(rem/phaseTotal())*100}%; background: linear-gradient(90deg, var(--warn), var(--warn2)); transition: none"></div></div>`;
  } else if (TIMER.phase === "window" && rem != null) {
    z.innerHTML = `<div class="lbl" style="color: #FF6B5A">LAST CALL · ANY TEAM</div>
      <div class="bc num" style="font-weight: 800; font-size: 40px; color: #FF4433; line-height: 1">${Math.ceil(rem)}</div>
      <div class="meter" style="width: 200px; margin: 6px auto 0"><div style="width:${(rem/phaseTotal())*100}%; background: #FF4433; transition: none"></div></div>`;
  } else if (TIMER.phase === "hammer") {
    z.innerHTML = `<div class="lbl" style="color: var(--acc)">HAMMER UP · AUCTIONEER'S CALL</div>`;
  } else if (TIMER.phase === "nobid") {
    z.innerHTML = `<div class="lbl" style="color: rgba(255,255,255,0.5)">NO BIDS · AUCTIONEER'S CALL</div>`;
  } else {
    z.innerHTML = "";
  }
}

function roleKey(r) { return {"BATTER": "BAT", "ALL-ROUNDER": "ALL-R", "WICKETKEEPER": "WK", "BOWLER": "BOWL"}[r] || r; }

function marketCounts() {
  const done = new Set(S.done_ids);
  const c = {"BAT": 0, "ALL-R": 0, "WK": 0, "BOWL": 0};
  let cheapWk = null;
  Object.values(PLAYERS).forEach(p => {
    if (done.has(p.id)) return;
    const k = roleKey(p.role);
    const kk = k === "BAT" ? "BAT" : k;
    c[kk === "BAT" ? "BAT" : kk] = (c[kk] || 0) + 1;
    if (p.role === "WICKETKEEPER" && (cheapWk == null || p.base_price_lakh < cheapWk)) cheapWk = p.base_price_lakh;
  });
  return {c, cheapWk};
}

function facts(me) {
  const out = [];
  const {c, cheapWk} = marketCounts();
  if ((me.roles.WK || 0) < 2 && cheapWk != null) out.push(`${c.WK} keepers left in the pool · cheapest ${fmt(cheapWk)}`);
  if (S.sold.length) {
    const last = S.sold[S.sold.length - 1];
    out.push(`Last sold: ${PLAYERS[last.player_id].name} to ${last.team} · ${fmt(last.price_lakh)}`);
    const big = S.sold.reduce((a, b) => b.price_lakh > a.price_lakh ? b : a);
    out.push(`Biggest buy today: ${PLAYERS[big.player_id].name} · ${fmt(big.price_lakh)} · ${big.team}`);
  }
  const rich = Object.values(S.teams).reduce((a, b) => b.purse_lakh > a.purse_lakh ? b : a);
  out.push(`Deepest purse in the room: ${rich.code} · ${fmt(rich.purse_lakh)}`);
  out.push(`${S.remaining} players still to come · ${S.sold_count} sold`);
  return out;
}

function rotateFact() {
  if (!S || document.getElementById("warroom").style.display === "none") return;
  const f = facts(S.teams[window.TEAM]);
  factIdx = (factIdx + 1) % f.length;
  const el = document.getElementById("fact");
  el.style.opacity = 0;
  setTimeout(() => { el.textContent = f[factIdx % f.length]; el.style.opacity = 1; }, 300);
}

function renderWarRoom(me) {
  const f = facts(me);
  const el = document.getElementById("fact");
  if (!el.textContent) el.textContent = f[0];

  const sg = document.getElementById("signing");
  if (me.bought.length) {
    const b = me.bought[me.bought.length - 1];
    sg.style.display = "block";
    sg.innerHTML = `<div class="slash" style="display: flex; align-items: center; background: color-mix(in srgb, var(--acc) 14%, transparent); border-left: 3px solid var(--acc); padding: 9px 14px">
      <div style="transform: skewX(12deg)">
        <div class="lbl" style="color: var(--acc)">New signing</div>
        <div class="bc it" style="font-weight: 800; font-size: 21px; color: #fff">${PLAYERS[b.player_id].name.toUpperCase()}</div>
      </div>
      <span class="bc num" style="margin-left: auto; transform: skewX(12deg); font-weight: 800; font-size: 19px; color: var(--acc)">${fmtCaps(b.price_lakh)}</span>
    </div>`;
  } else sg.style.display = "none";

  document.getElementById("squadn").textContent = me.squad_size + " players · " + me.overseas_total + " overseas";
  const pretty = {"BAT": me.roles.BAT, "ALL-R": me.roles.AR, "WK": me.roles.WK, "BOWL": me.roles.BOWL};
  const maxRole = Math.max(1, ...Object.values(pretty));
  document.getElementById("rolebars").innerHTML = Object.entries(pretty).map(([r, n]) => `
    <div style="display: flex; align-items: center; gap: 10px">
      <span class="bc" style="font-weight: 700; font-size: 13px; letter-spacing: 1px; width: 44px; color: var(--dim)">${r}</span>
      <div class="meter" style="flex: 1; height: 10px"><div style="width:${(n/maxRole)*100}%"></div></div>
      <span class="bc num" style="font-weight: 800; font-size: 16px; width: 16px; text-align: right">${n}</span>
    </div>`).join("");

  const start = me.purse_lakh + me.bought.reduce((a, b) => a + b.price_lakh, 0);
  const leftFrac = start > 0 ? me.purse_lakh / start : 0;
  const deg = Math.round(leftFrac * 360);
  const dial = document.getElementById("dial");
  dial.style.background = `conic-gradient(var(--acc) 0deg ${deg}deg, rgba(255,255,255,0.08) ${deg}deg 360deg)`;
  dial.style.boxShadow = "0 0 30px color-mix(in srgb, var(--acc) 20%, transparent)";
  document.getElementById("dialval").textContent = (me.purse_lakh / 100).toFixed(2);
  document.getElementById("spendbars").innerHTML = me.bought.length
    ? me.bought.slice(-4).reverse().map(b => {
        const w = Math.max(6, (b.price_lakh / Math.max(...me.bought.map(x => x.price_lakh))) * 100);
        return `<div style="display: flex; justify-content: space-between; font-size: 10px; font-weight: 700; color: var(--dim)"><span>${PLAYERS[b.player_id].name}</span><span style="color: var(--acc)">${fmt(b.price_lakh)}</span></div>
        <div class="meter" style="height: 7px; margin: 3px 0 8px"><div style="width:${w}%"></div></div>`;
      }).join("")
    : `<div class="lbl">No buys yet · full purse ready</div>`;

  renderSquadReport(me);

  const {c, cheapWk} = marketCounts();
  const needWk = (me.roles.WK || 0) < 2;
  document.getElementById("market").innerHTML = [["BAT", c.BAT, false], ["ALL-R", c["ALL-R"], false], ["WK", c.WK, needWk], ["BOWL", c.BOWL, false]].map(([k, n, hot]) => `
    <div class="slash ${hot ? "warn" : "soft"}" style="flex: 1; text-align: center; padding: 8px 0${hot ? "; border-bottom: 2px solid var(--warn)" : ""}">
      <span style="display: block; transform: skewX(12deg)">
        <span class="bc num" style="display: block; font-weight: 800; font-size: 22px${hot ? "; color: var(--warn2)" : ""}">${n}</span>
        <span class="lbl" style="font-size: 7px${hot ? "; color: var(--warn2)" : ""}">${k}</span>
      </span>
    </div>`).join("");
  document.getElementById("marketline").textContent = cheapWk != null ? "Cheapest keeper left: " + fmt(cheapWk) : "";

  const maxPurse = Math.max(...Object.values(S.teams).map(t => t.purse_lakh), 1);
  document.getElementById("rivals").innerHTML = Object.values(S.teams).sort((a, b) => b.purse_lakh - a.purse_lakh).map(t => {
    const mine = t.code === window.TEAM;
    return `<div style="display: flex; align-items: center; gap: 8px">
      <span class="bc" style="font-weight: ${mine ? 800 : 700}; font-size: 13px; width: 38px; color: ${mine ? "var(--acc)" : "var(--dim)"}">${t.code}</span>
      <div class="meter" style="flex: 1; height: 9px"><div style="width:${(t.purse_lakh/maxPurse)*100}%; background: ${mine ? "" : t.color}; ${mine ? "" : "box-shadow:none"}"></div></div>
      <span class="num" style="font-size: 10px; font-weight: ${mine ? 800 : 700}; width: 74px; text-align: right; color: ${mine ? "var(--acc)" : "var(--dim)"}">${(t.purse_lakh/100).toFixed(2)} · ${t.slots_left}</span>
    </div>`;
  }).join("");

  const rows = [];
  me.bought.slice().reverse().forEach(b => {
    const p = PLAYERS[b.player_id];
    rows.push(`<div style="display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px solid rgba(255,255,255,0.07)">
      <span style="font-size: 13px; font-weight: 700; color: var(--acc)">${p.name}</span>
      <span class="lbl" style="color: var(--acc)">${roleKey(p.role)}${p.overseas ? " · OS" : ""} · ${fmt(b.price_lakh)}</span></div>`);
  });
  me.retained.forEach(p => {
    rows.push(`<div style="display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px solid rgba(255,255,255,0.07)">
      <span style="font-size: 13px; font-weight: 600; color: rgba(255,255,255,0.8)">${p.name}</span>
      <span class="lbl">${p.role || "?"}${p.overseas ? " · OS" : ""}</span></div>`);
  });
  document.getElementById("squadlist").innerHTML = rows.join("");

  document.getElementById("nextup").textContent =
    S.lot && S.lot.status === "sold" ? "LOT COMPLETE · WAITING FOR THE AUCTIONEER" : "WAITING FOR THE NEXT LOT";
}

function renderSquadReport(me) {
  const done = new Set(S.done_ids || []);
  const pool = Object.values(PLAYERS).filter(p => !done.has(p.id));
  const lines = [];

  const slots = me.slots_left;
  if (slots > 0) {
    lines.push(`${slots} slot${slots > 1 ? "s" : ""} to fill · ${fmt(me.purse_lakh)} left · ${fmt(Math.floor(me.purse_lakh / slots))} per slot`);
  } else {
    lines.push(`Squad full · ${fmt(me.purse_lakh)} unspent`);
  }

  const wk = me.roles.WK || 0;
  const wkPool = pool.filter(p => p.role === "WICKETKEEPER");
  if (wk === 0) lines.push(`No wicketkeeper in squad · ${wkPool.length} left in pool (${wkPool.filter(p => p.status === "Capped").length} capped)`);
  else lines.push(`${wk} wicketkeeper${wk > 1 ? "s" : ""} in squad`);

  lines.push(`Bowling stock: ${me.roles.BOWL || 0} specialist bowlers · ${me.roles.AR || 0} all-rounders`);
  lines.push(`Batting stock: ${me.roles.BAT || 0} specialist batters`);

  const osLeft = me.overseas_slots_left;
  const osPool = pool.filter(p => p.overseas).length;
  lines.push(`Overseas: ${me.overseas_total} of 8 signed · ${osLeft} slot${osLeft === 1 ? "" : "s"} open · ${osPool} overseas players left in pool`);

  if (me.bought.length) {
    const spent = me.bought.reduce((a, b) => a + b.price_lakh, 0);
    const top = me.bought.reduce((a, b) => b.price_lakh > a.price_lakh ? b : a);
    lines.push(`Biggest buy: ${PLAYERS[top.player_id].name} · ${Math.round((top.price_lakh / spent) * 100)}% of your spend`);
    const capped = me.bought.filter(b => PLAYERS[b.player_id].status === "Capped").length;
    lines.push(`Auction buys: ${capped} capped · ${me.bought.length - capped} uncapped`);
  }

  const cappedPool = pool.filter(p => p.status === "Capped").length;
  lines.push(`Pool remaining: ${pool.length} players · ${cappedPool} capped`);

  document.getElementById("squadreport").innerHTML = lines.map(l =>
    `<div class="slash soft" style="padding: 7px 12px; border-left: 2px solid var(--acc)">
      <span style="font-size: 12px; font-weight: 600; color: rgba(255,255,255,0.8)">${l}</span></div>`).join("");
}

async function tapBid() {
  snd();
  const r = await fetch("/api/bid", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({code: window.CODE})});
  if (!r.ok) {
    const d = await r.json();
    document.getElementById("headroom").textContent = (d.error || "bid rejected").toUpperCase();
  }
}

async function tapLeave() {
  await fetch("/api/leave", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({code: window.CODE})});
}

function rqFilter() {
  const q = document.getElementById("rq").value.toLowerCase();
  const box = document.getElementById("rqresults");
  if (q.length < 2) { box.innerHTML = ""; return; }
  const done = new Set(S ? S.done_ids : []);
  const hits = Object.values(PLAYERS).filter(p => !done.has(p.id) && p.name.toLowerCase().includes(q)).slice(0, 8);
  box.innerHTML = hits.map(p =>
    `<div onclick="rqAdd(${p.id})" style="display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,0.07); cursor: pointer">
      <span style="font-size: 13px">${p.name}</span><span class="lbl">${fmt(p.base_price_lakh)}</span></div>`).join("");
}
function rqAdd(id) { if (!picked.includes(id)) picked.push(id); renderPicked(); }
function rqRemove(id) { picked = picked.filter(x => x !== id); renderPicked(); }
function downloadSquadCard() {
  const me = S && S.teams[window.TEAM];
  if (!me) return;
  const W = 1080, H = 1350;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const x = cv.getContext("2d");

  const g = x.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, THEME.bg1); g.addColorStop(0.65, THEME.bg2); g.addColorStop(1, THEME.bg3);
  x.fillStyle = g; x.fillRect(0, 0, W, H);

  x.save();
  x.globalAlpha = 0.05;
  x.fillStyle = THEME.acc;
  x.font = "italic 800 420px 'Barlow Condensed', sans-serif";
  x.fillText(window.TEAM, W - 420, H - 60);
  x.restore();

  x.save();
  x.translate(0, 0); x.transform(1, 0, -0.21, 1, 0, 0);
  x.fillStyle = THEME.acc; x.fillRect(60, 64, 10, 74);
  x.globalAlpha = 0.35; x.fillRect(84, 64, 6, 74);
  x.restore();

  x.fillStyle = "rgba(255,255,255,0.55)";
  x.font = "700 26px 'DM Sans', sans-serif";
  x.fillText("GROWSPORTS AUCTION ARENA · IPL 2027 MOCK AUCTION", 110, 96);

  x.fillStyle = "#FFFFFF";
  x.font = "italic 800 88px 'Barlow Condensed', sans-serif";
  x.fillText((me.name || window.TEAM).toUpperCase(), 104, 196);

  x.fillStyle = THEME.acc;
  x.font = "700 34px 'DM Sans', sans-serif";
  x.fillText("OWNER · " + (window.OWNER || "").toUpperCase(), 106, 248);

  const bought = me.bought || [];
  x.fillStyle = "rgba(255,255,255,0.45)";
  x.font = "700 26px 'DM Sans', sans-serif";
  x.fillText("PLAYERS SIGNED AT AUCTION · " + bought.length, 106, 330);

  const rows = bought.slice(0, 16);
  const rh = rows.length > 11 ? 52 : 62;
  rows.forEach((b, i) => {
    const p = PLAYERS[b.player_id] || {};
    const y = 380 + i * rh;
    x.save();
    x.transform(1, 0, -0.21, 1, 0, 0);
    x.globalAlpha = 0.1; x.fillStyle = THEME.acc;
    x.fillRect(130, y - 34, 820, rh - 10);
    x.restore();
    x.fillStyle = "#FFFFFF";
    x.font = "italic 700 " + (rh > 55 ? 40 : 34) + "px 'Barlow Condensed', sans-serif";
    x.fillText((p.name || "").toUpperCase(), 130, y);
    x.fillStyle = THEME.acc;
    x.font = "800 " + (rh > 55 ? 34 : 30) + "px 'DM Sans', sans-serif";
    x.textAlign = "right";
    x.fillText(fmt(b.price_lakh), 950, y);
    x.textAlign = "left";
    x.fillStyle = "rgba(255,255,255,0.4)";
    x.font = "600 20px 'DM Sans', sans-serif";
    x.fillText((p.role || "") + (p.overseas ? " · OVERSEAS" : ""), 132, y + 24 - (rh > 55 ? 0 : 4));
  });
  if (!bought.length) {
    x.fillStyle = "rgba(255,255,255,0.35)";
    x.font = "italic 700 44px 'Barlow Condensed', sans-serif";
    x.fillText("THE WAR CHEST IS FULL. THE HUNT BEGINS.", 130, 430);
  }

  const spent = bought.reduce((a, b) => a + b.price_lakh, 0);
  const fy = H - 150;
  x.fillStyle = "rgba(255,255,255,0.45)";
  x.font = "700 26px 'DM Sans', sans-serif";
  x.fillText("SPENT", 106, fy);
  x.fillText("PURSE LEFT", 460, fy);
  x.fillText("SQUAD SIZE", 820, fy);
  x.font = "800 56px 'DM Sans', sans-serif";
  x.fillStyle = "#FFFFFF";
  x.fillText(fmt(spent) || "₹0 L", 106, fy + 62);
  x.fillStyle = THEME.acc;
  x.fillText(fmt(me.purse_lakh), 460, fy + 62);
  x.fillStyle = "#FFFFFF";
  x.fillText(String((me.retained ? me.retained.length : 0) + bought.length), 820, fy + 62);

  const link = document.createElement("a");
  link.download = window.TEAM + "-squad-" + (window.OWNER || "owner").replace(/\s+/g, "-") + ".png";
  cv.toBlob(b => {
    link.href = URL.createObjectURL(b);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  });
  snd();
}

function renderPicked() {
  document.getElementById("rqchosen").innerHTML = picked.map(id =>
    `<span class="slash soft" onclick="rqRemove(${id})" style="padding: 5px 12px; cursor: pointer"><span style="font-size: 11px; font-weight: 700">${PLAYERS[id].name} x</span></span>`).join("");
}
async function submitRequests() {
  const r = await fetch("/api/requests", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({code: window.CODE, player_ids: picked})});
  const d = await r.json();
  document.getElementById("rqmsg").textContent = d.ok ? d.count + " requests sent" : "failed";
}

boot();
