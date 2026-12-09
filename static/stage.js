let PLAYERS = {};
let S = null;
let TIMER = {phase: null, deadline: null, pace: "normal"};
let skew = 0;
let prevPid = null;
let prevPrice = null;
let prevStatus = null;
let lastShownPid = null;
let AC = null;
let soundOn = false;

function fmt(lakh) {
  if (lakh == null) return "";
  if (lakh >= 100) return "₹" + (lakh / 100).toFixed(2) + " Cr";
  return "₹" + lakh + " L";
}
function crore(lakh) { return "₹" + (lakh / 100).toFixed(2); }

function enableSound() {
  if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
  AC.resume();
  soundOn = true;
  document.getElementById("soundbtn").textContent = "SOUND LIVE";
  document.getElementById("soundbtn").style.color = "#FFD75E";
}
function tickSound() {
  if (!soundOn || !AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = "square"; o.frequency.value = 1400;
  g.gain.setValueAtTime(0.05, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.07);
  o.connect(g); g.connect(AC.destination);
  o.start(); o.stop(AC.currentTime + 0.08);
}
function hammerSound() {
  if (!soundOn || !AC) return;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = "sine"; o.frequency.setValueAtTime(120, AC.currentTime);
  o.frequency.exponentialRampToValueAtTime(45, AC.currentTime + 0.25);
  g.gain.setValueAtTime(0.5, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + 0.3);
  o.connect(g); g.connect(AC.destination);
  o.start(); o.stop(AC.currentTime + 0.32);
  const n = AC.createBufferSource();
  const buf = AC.createBuffer(1, AC.sampleRate * 0.12, AC.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
  n.buffer = buf;
  const g2 = AC.createGain(); g2.gain.value = 0.25;
  n.connect(g2); g2.connect(AC.destination);
  n.start();
}
function cheerSound() {
  if (!soundOn || !AC) return;
  [[523, 0], [659, 0.1], [784, 0.2], [1046, 0.32]].forEach(([f, dl]) => {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = "triangle"; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, AC.currentTime + dl);
    g.gain.exponentialRampToValueAtTime(0.12, AC.currentTime + dl + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + dl + 0.6);
    o.connect(g); g.connect(AC.destination);
    o.start(AC.currentTime + dl); o.stop(AC.currentTime + dl + 0.65);
  });
}

async function boot() {
  const r = await fetch("/api/players");
  (await r.json()).forEach(p => PLAYERS[p.id] = p);
  connect();
  setInterval(tickTimer, 250);
}

function connect() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(proto + "://" + location.host + "/ws");
  ws.onmessage = e => {
    const d = JSON.parse(e.data);
    S = d.state; TIMER = d.timer;
    skew = d.now - Date.now() / 1000;
    react();
    render();
  };
  ws.onclose = () => setTimeout(connect, 1500);
}

function remaining() {
  if (!TIMER.deadline) return null;
  return Math.max(0, TIMER.deadline - (Date.now() / 1000 + skew));
}

function phaseTotal() {
  const fast = TIMER.pace === "fast";
  if (TIMER.phase === "decision") return fast ? 12 : 30;
  if (TIMER.phase === "window") return fast ? 8 : 15;
  if (TIMER.phase === "calling") return fast ? 8 : 15;
  return 1;
}

function tickTimer() {
  const rem = remaining();
  const count = document.getElementById("tcount");
  const bar = document.getElementById("tbar");
  if (!count || rem == null) return;
  count.textContent = Math.ceil(rem);
  if (bar) bar.style.width = Math.max(0, (rem / phaseTotal()) * 100) + "%";
}

function react() {
  const lot = S.lot;
  if (!lot) { prevPid = null; prevPrice = null; prevStatus = null; return; }
  if (lot.price !== prevPrice && lot.price != null && lot.player_id === prevPid) tickSound();
  if (lot.status === "sold" && prevStatus !== "sold") soldSequence(lot);
  if (lot.status === "unsold" && prevStatus !== "unsold") unsoldSequence(lot);
  if (["open", "decision", "window"].includes(lot.status) && prevStatus && !["open", "decision", "window"].includes(prevStatus)) {
    document.getElementById("soldlayer").style.display = "none";
  }
  prevPid = lot.player_id; prevPrice = lot.price; prevStatus = lot.status;
}

function setSpot(color) {
  document.documentElement.style.setProperty("--spot", color || "#FFD75E");
}

function soldSequence(lot) {
  hammerSound();
  setTimeout(cheerSound, 350);
  const arena = document.getElementById("arena");
  arena.classList.remove("arena-shake"); void arena.offsetWidth; arena.classList.add("arena-shake");
  const t = S.teams[lot.leader];
  const p = lot.player;
  const bits = [t.color, "#FFFFFF", "#FFD75E", "#E8650A", t.color, "#FFFFFF"];
  const confetti = Array.from({length: 22}, (_, i) =>
    `<span class="confetti" style="left:${2 + i * 4.4}%;background:${bits[i % 6]};animation-delay:${(i % 6) * 0.1}s"></span>`).join("");
  const layer = document.getElementById("soldlayer");
  layer.innerHTML = `
  <div class="fullmoment" style="background: rgba(8,6,2,0.9)">
    ${confetti}
    <svg class="gavel" viewBox="0 0 120 120" width="110" height="110" fill="none" stroke="#FFD75E" stroke-width="7" stroke-linecap="round" aria-hidden="true">
      <rect x="30" y="18" width="44" height="26" rx="6" transform="rotate(-35 52 31)" fill="#FFD75E" stroke="none"></rect>
      <line x1="48" y1="52" x2="92" y2="96"></line>
      <line x1="16" y1="104" x2="64" y2="104" stroke-width="9"></line>
    </svg>
    <div class="bc it stamp" style="font-weight: 800; font-size: 130px; line-height: 1; color: #FFFFFF; text-shadow: 0 0 60px ${t.color}">SOLD!</div>
    <div class="rise" style="display: flex; align-items: center; gap: 18px; animation-delay: 0.25s">
      <div class="bc" style="width: 78px; height: 78px; border-radius: 50%; background: ${t.color}; color: ${t.text_on_color}; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 22px; box-shadow: 0 0 40px ${t.color}99">${t.code}</div>
      <div style="text-align: left">
        <div class="bc it" style="font-weight: 800; font-size: 42px; line-height: 1; color: #fff">${p.name.toUpperCase()}</div>
        <div class="lbl" style="letter-spacing: 3px; margin-top: 4px">JOINS ${t.name.toUpperCase()}</div>
      </div>
    </div>
    <div class="bc num rise" style="font-weight: 800; font-size: 96px; line-height: 1; color: #FFD75E; text-shadow: 0 0 70px rgba(255,200,40,0.5); animation-delay: 0.4s">${fmt(lot.price).toUpperCase()}</div>
    <div class="rise" style="display: flex; gap: 12px; animation-delay: 0.55s">
      <span class="slash soft" style="padding: 8px 16px"><span class="lbl" style="color: #FFF6DC">${(lot.price / lot.base).toFixed(1)}x BASE PRICE</span></span>
      <span class="slash soft" style="padding: 8px 16px"><span class="lbl" style="color: #FFF6DC">${t.code} PURSE LEFT ${fmt(t.purse_lakh).toUpperCase()}</span></span>
    </div>
  </div>`;
  layer.style.display = "block";
}

function unsoldSequence(lot) {
  hammerSound();
  const layer = document.getElementById("soldlayer");
  layer.innerHTML = `
  <div class="fullmoment" style="background: rgba(8,6,2,0.92)">
    <div class="bc it stamp" style="font-weight: 800; font-size: 100px; color: rgba(255,246,220,0.45)">UNSOLD</div>
    <div class="bc it" style="font-weight: 800; font-size: 34px; color: #fff">${lot.player.name.toUpperCase()}</div>
    <div class="lbl" style="letter-spacing: 3px">CAN RETURN IN THE ACCELERATED ROUND</div>
  </div>`;
  layer.style.display = "block";
  setTimeout(() => { if (S.lot && S.lot.status === "unsold") layer.style.display = "none"; }, 5000);
}

function render() {
  if (!S) return;
  document.getElementById("topmeta").textContent = S.sold_count + " SOLD · " + S.remaining + " TO COME";
  const lot = S.lot;
  const live = lot && ["open", "decision", "window"].includes(lot.status);
  setSpot(live && lot.leader ? S.teams[lot.leader].color : "#FFD75E");
  document.getElementById("lotghost").textContent = lot ? "LOT " + lot.player_id : "GROWSPORTS";
  renderMain();
  renderStrip();
}

function stageCell(label, value) {
  if (value == null || value === "") return "";
  return `<span class="slash soft" style="padding: 5px 12px"><span class="lbl" style="font-size: 9px; color: rgba(255,246,220,0.45)">${label}</span>
    <span style="font-size: 13px; font-weight: 700; color: #FFF6DC; margin-left: 6px">${value}</span></span>`;
}

function stageStats(p) {
  const full = PLAYERS[p.id] || p;
  const caps = [full.test_caps ? full.test_caps + " TEST" : null,
                full.odi_caps ? full.odi_caps + " ODI" : null,
                full.t20_caps ? full.t20_caps + " T20I" : null].filter(Boolean).join(" · ");
  let cells = "";
  cells += stageCell("AGE", full.age);
  cells += stageCell("BAT", full.bat);
  cells += stageCell("BOWL", full.bowl ? full.bowl.replace("RIGHT ARM", "RA").replace("LEFT ARM", "LA") : null);
  cells += stageCell("CAPS", caps || null);
  cells += stageCell("IPL", full.ipl_matches != null ? full.ipl_matches + " MATCHES" : null);
  cells += stageCell("2026", full.team_2026 ? full.team_2026 + (full.ipl_2026_matches ? " · " + full.ipl_2026_matches + " GAMES" : "") : "NOT IN IPL 2026");
  if (full.career) {
    if (full.career.runs) cells += stageCell("IPL RUNS", full.career.runs + (full.career.sr ? " · SR " + full.career.sr : ""));
    if (full.career.wkts) cells += stageCell("IPL WKTS", full.career.wkts + (full.career.econ ? " · ECON " + full.career.econ : ""));
  }
  return cells;
}

function renderMain() {
  const main = document.getElementById("main");
  const lot = S.lot;
  const live = lot && ["open", "decision", "window"].includes(lot.status);

  if (!live) { lastShownPid = null; renderInterstitial(main); return; }

  const p = lot.player;
  const leader = lot.leader ? S.teams[lot.leader] : null;
  const rem = remaining();
  const fresh = lot.player_id !== lastShownPid;
  lastShownPid = lot.player_id;

  let timerHtml = "";
  if (TIMER.phase === "calling" && rem != null) {
    timerHtml = `<div style="margin-top: 14px; display: flex; justify-content: flex-end; align-items: center; gap: 12px">
      <span class="lbl" style="color: #FF9E4D; letter-spacing: 3px">ANY TAKERS? · OPENING BID WANTED</span>
      <span class="bc num" id="tcount" style="font-weight: 800; font-size: 36px; color: #FF8A2A">${Math.ceil(rem)}</span>
      <div class="meter" style="width: 150px; height: 5px"><div id="tbar" style="width:${(rem/phaseTotal())*100}%; background: linear-gradient(90deg, #FF8A2A, #FFB03B); transition: none"></div></div></div>`;
  } else if (TIMER.phase === "nobid") {
    timerHtml = `<div class="lbl" style="margin-top: 14px; text-align: right; color: rgba(255,246,220,0.5); letter-spacing: 4px">NO BIDS · AUCTIONEER'S CALL</div>`;
  } else if (TIMER.phase === "decision" && rem != null) {
    timerHtml = `<div style="margin-top: 14px; display: flex; justify-content: flex-end; align-items: center; gap: 12px">
      <span class="lbl" style="color: #FF9E4D; letter-spacing: 3px">DECISION WINDOW</span>
      <span class="bc num" id="tcount" style="font-weight: 800; font-size: 36px; color: #FF8A2A">${Math.ceil(rem)}</span>
      <div class="meter" style="width: 150px; height: 5px"><div id="tbar" style="width:${(rem/phaseTotal())*100}%; background: linear-gradient(90deg, #FF8A2A, #FFB03B); transition: none"></div></div></div>`;
  } else if (TIMER.phase === "window" && rem != null) {
    timerHtml = `<div style="margin-top: 14px; display: flex; justify-content: flex-end; align-items: center; gap: 12px">
      <span class="lbl" style="color: #FF6B5A; letter-spacing: 3px">LAST CALL · ANY TEAM</span>
      <span class="bc num" id="tcount" style="font-weight: 800; font-size: 36px; color: #FF4433">${Math.ceil(rem)}</span>
      <div class="meter" style="width: 150px; height: 5px"><div id="tbar" style="width:${(rem/phaseTotal())*100}%; background: #FF4433; transition: none"></div></div></div>`;
  } else if (TIMER.phase === "hammer") {
    timerHtml = `<div class="lbl" style="margin-top: 14px; text-align: right; color: #FFD75E; letter-spacing: 4px">GOING ONCE... GOING TWICE...</div>`;
  }

  const ticker = (lot.bids || []).slice(-5).reverse().map((b, i) => {
    const t = S.teams[b.team];
    return `<div class="slash soft ${i === 0 ? "tickrow" : ""}" style="padding: 5px 16px; opacity: ${1 - i * 0.16}">
      <span style="font-size: 12px; color: rgba(255,246,220,0.85)"><b style="color:${t.color}">${b.team}</b> ${fmt(b.price)}</span></div>`;
  }).join("");

  main.innerHTML = `
    <div style="flex: 1.1" class="${fresh ? "sweep" : ""}">
      <div class="slash warn" style="padding: 6px 18px"><span class="lbl" style="color: #FF9E4D; letter-spacing: 4px; font-size: 12px">Now on the block</span></div>
      <div class="bc it" style="margin-top: 14px; font-weight: 800; font-size: 110px; line-height: 0.9; color: #FFFFFF; text-shadow: 0 0 60px color-mix(in srgb, var(--spot) 30%, transparent)">${p.name.toUpperCase().replace(" ", "<br>")}</div>
      <div style="margin-top: 16px; display: flex; gap: 18px" class="lbl">
        <span style="letter-spacing: 3px">${p.country.toUpperCase()}</span><span style="opacity: 0.3">/</span>
        <span style="letter-spacing: 3px">${p.role}</span><span style="opacity: 0.3">/</span>
        <span style="letter-spacing: 3px">${p.status.toUpperCase()}</span><span style="opacity: 0.3">/</span>
        <span style="letter-spacing: 3px">BASE ${fmt(p.base_price_lakh).toUpperCase()}</span>
      </div>
      <div style="margin-top: 12px; display: flex; flex-wrap: wrap; gap: 8px">${stageStats(p)}</div>
    </div>
    <div style="flex: 1; text-align: right">
      <div class="lbl" style="letter-spacing: 5px">Current bid</div>
      <div class="bc num" style="font-weight: 800; font-size: 170px; line-height: 0.95; color: #FFD75E; text-shadow: 0 0 80px rgba(255,200,40,0.5)">${lot.price ? crore(lot.price) : crore(lot.base)}</div>
      <div class="bc" style="font-weight: 800; font-size: 44px; line-height: 1; color: rgba(255,215,94,0.8); margin-top: -4px">CRORE</div>
      <div style="margin-top: 14px">${leader ? `<span class="slash" style="background: linear-gradient(90deg, ${leader.color}, ${leader.color}CC); padding: 8px 24px; box-shadow: 0 0 30px ${leader.color}80">
        <span class="bc" style="font-weight: 800; font-size: 20px; letter-spacing: 2px; color: ${leader.text_on_color}">${leader.code} LEAD</span></span>`
        : `<span class="lbl" style="letter-spacing: 3px">OPENING PRICE · PADDLES READY</span>`}</div>
      ${timerHtml}
      <div style="margin-top: 16px; display: inline-flex; flex-direction: column; gap: 6px; align-items: flex-end">${ticker}</div>
    </div>`;
}

function renderInterstitial(main) {
  const sold = S.sold || [];
  const last3 = sold.slice(-3).reverse().map(r => {
    const t = S.teams[r.team];
    return `<div class="slash soft" style="padding: 8px 18px"><span style="font-size: 14px"><b style="color:${t.color}">${r.team}</b> signed ${PLAYERS[r.player_id].name} · <b style="color:#FFD75E">${fmt(r.price_lakh)}</b></span></div>`;
  }).join("");
  let bigHtml = "";
  if (sold.length) {
    const big = sold.reduce((a, b) => b.price_lakh > a.price_lakh ? b : a);
    bigHtml = `<div class="lbl" style="letter-spacing: 4px; margin-top: 26px">Biggest buy today</div>
      <div class="bc it" style="font-weight: 800; font-size: 54px; color: #fff">${PLAYERS[big.player_id].name.toUpperCase()} · <span class="num" style="color: #FFD75E">${fmt(big.price_lakh).toUpperCase()}</span></div>`;
  }
  main.innerHTML = `
    <div style="flex: 1; text-align: center">
      <div class="bc it" style="font-weight: 800; font-size: 54px"><span style="color: #FFD75E">GROW</span>SPORTS <span style="color: #E8650A">AUCTION ARENA</span></div>
      <div class="lbl" style="letter-spacing: 4px; margin-top: 6px">${sold.length ? "BETWEEN LOTS · THE STORY SO FAR" : "THE AUCTION BEGINS SHORTLY"}</div>
      ${bigHtml}
      <div style="margin-top: 22px; display: inline-flex; flex-direction: column; gap: 8px">${last3}</div>
    </div>`;
}

function renderStrip() {
  const maxPurse = Math.max(...Object.values(S.teams).map(t => t.purse_lakh), 1);
  const lot = S.lot;
  const live = lot && ["open", "decision", "window"].includes(lot.status);
  const leadCode = live ? lot.leader : null;
  const outs = live ? (lot.out || []) : [];
  document.getElementById("strip").innerHTML = Object.values(S.teams).map(t => {
    const hot = t.code === leadCode;
    const isOut = outs.includes(t.code);
    return `<div style="flex: 1; ${isOut ? "opacity: 0.3" : ""}">
      <div style="display: flex; justify-content: space-between; font-size: 10px; font-weight: ${hot ? 800 : 700}; color: ${hot ? t.color : "rgba(255,246,220,0.6)"}">
        <span>${t.code}${isOut ? " · OUT" : ""}</span><span class="num">${(t.purse_lakh/100).toFixed(2)}</span></div>
      <div style="margin-top: 4px; height: 4px; background: rgba(255,246,220,0.1)">
        <div style="width:${(t.purse_lakh/maxPurse)*100}%; height: 4px; background: ${t.color}; ${hot ? "box-shadow: 0 0 10px " + t.color : ""}; transition: width 0.5s ease"></div></div>
    </div>`;
  }).join("");
}

boot();
