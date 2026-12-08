import pdfplumber, json

# parse the official auction list pdf into data/players.json
pdf = pdfplumber.open("data/auction_list.pdf")
rows = []
for page in pdf.pages:
    t = page.extract_table()
    if not t:
        continue
    for r in t:
        if not r or not r[0] or not r[0].strip().isdigit():
            continue
        rows.append([(c or "").replace("\n", " ").strip() for c in r])

def num(x):
    x = x.strip()
    return int(x) if x.isdigit() else None

players = []
for r in rows:
    name = (r[3] + " " + r[4]).strip()
    country = r[5]
    players.append({
        "id": int(r[0]),
        "set_no": int(r[1]),
        "set_code": r[2],
        "name": name,
        "country": country,
        "state_assoc": r[6] or None,
        "dob": r[7],
        "age": num(r[8]),
        "role": r[9],
        "bat": r[10] or None,
        "bowl": r[11] or None,
        "test_caps": num(r[12]),
        "odi_caps": num(r[13]),
        "t20_caps": num(r[14]),
        "ipl_matches": num(r[15]),
        "team_2026": r[16] or None,
        "ipl_2026_matches": num(r[17]),
        "status": r[18],
        "base_price_lakh": int(r[19]),
        "overseas": country != "India",
    })

players.sort(key=lambda p: p["id"])
with open("data/players.json", "w") as f:
    json.dump(players, f, indent=1)

print("players:", len(players))
print("sets:", len(set(p["set_code"] for p in players)))
from collections import Counter
print("status:", dict(Counter(p["status"] for p in players)))
print("overseas:", sum(p["overseas"] for p in players), "indian:", sum(not p["overseas"] for p in players))
print("at 200L:", sum(p["base_price_lakh"] == 200 for p in players))
print("price range:", min(p["base_price_lakh"] for p in players), "to", max(p["base_price_lakh"] for p in players))
print("roles:", dict(Counter(p["role"] for p in players)))
ids = [p["id"] for p in players]
print("ids contiguous:", ids == list(range(1, len(players) + 1)))
