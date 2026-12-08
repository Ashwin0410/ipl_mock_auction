const THEMES = {
  CSK:  {acc: "#FFD75E", acc2: "#D9A400", bg1: "#241A00", bg2: "#120D00", bg3: "#0A0700", tx: "#FFF6DC", badgeBg: "#241A00", badgeTx: "#FFD75E"},
  MI:   {acc: "#4DA6FF", acc2: "#1D6CC4", bg1: "#07234A", bg2: "#03122A", bg3: "#020A18", tx: "#EAF3FF", badgeBg: "#031226", badgeTx: "#4DA6FF"},
  RCB:  {acc: "#FF5A5A", acc2: "#B51218", bg1: "#4A0A0E", bg2: "#1C0507", bg3: "#0C0506", tx: "#FFECEC", badgeBg: "#1C0507", badgeTx: "#FF5A5A"},
  KKR:  {acc: "#C9A2FF", acc2: "#7A3BBE", bg1: "#2A1246", bg2: "#140823", bg3: "#0A0412", tx: "#F3EAFF", badgeBg: "#140823", badgeTx: "#C9A2FF"},
  RR:   {acc: "#FF6FB5", acc2: "#C4157A", bg1: "#3D0A28", bg2: "#1C0412", bg3: "#0E0209", tx: "#FFE9F4", badgeBg: "#1C0412", badgeTx: "#FF6FB5"},
  SRH:  {acc: "#FF9A4D", acc2: "#D4550E", bg1: "#3D1A04", bg2: "#1E0C02", bg3: "#0F0601", tx: "#FFF0E3", badgeBg: "#1E0C02", badgeTx: "#FF9A4D"},
  PBKS: {acc: "#FF5A66", acc2: "#B5121F", bg1: "#42080E", bg2: "#1E0407", bg3: "#0E0203", tx: "#FFEBED", badgeBg: "#1E0407", badgeTx: "#FF5A66"},
  DC:   {acc: "#6FA8FF", acc2: "#2561AE", bg1: "#0A2250", bg2: "#04112A", bg3: "#020916", tx: "#EAF1FF", badgeBg: "#04112A", badgeTx: "#6FA8FF"},
  LSG:  {acc: "#4DD6F5", acc2: "#0E93BE", bg1: "#043444", bg2: "#021A23", bg3: "#010E13", tx: "#E8F9FF", badgeBg: "#021A23", badgeTx: "#4DD6F5"},
  GT:   {acc: "#E3C27A", acc2: "#9E7E2E", bg1: "#1A2A4E", bg2: "#0C1529", bg3: "#060B16", tx: "#F2F0E6", badgeBg: "#0C1529", badgeTx: "#E3C27A"},
};

function applyTheme(code) {
  const t = THEMES[code] || THEMES.CSK;
  const r = document.documentElement.style;
  r.setProperty("--acc", t.acc);
  r.setProperty("--acc2", t.acc2);
  r.setProperty("--bg1", t.bg1);
  r.setProperty("--bg2", t.bg2);
  r.setProperty("--bg3", t.bg3);
  r.setProperty("--tx", t.tx);
  return t;
}
