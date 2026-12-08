# GrowSports IPL Mini Auction 2027

Live mock auction app for the GrowSports event on 10 and 11 December 2026.

## Setup

```
python -m venv venv
venv\Scripts\activate       (Windows)  or  source venv/bin/activate
pip install -r requirements.txt
python scripts/build_players.py     (needs data/auction_list.pdf, the official list)
uvicorn app.main:app --reload
```

## URLs

- /            join screen, students enter team codes
- /team/CODE   student team page (codes in app/main.py, e.g. CSK-204)
- /admin/HOST-2027   host dashboard
- /stage       broadcast view to screen share on Zoom, no code needed

## Day of event

- Change TEAM_CODES and ADMIN_CODE in app/main.py before sharing anything.
- Run one practice lot first so students learn the buttons.
- Timers: 6s inactivity, then 30s decision, then 15s last call, then hammer. SOLD is always your button, nothing sells automatically.
- Every event is logged to data/events.jsonl. Snapshots in data/snapshots/latest.json. Day 2 resumes automatically from the snapshot.
- To reset the auction completely: stop the server, delete data/snapshots/latest.json, start again (keep events.jsonl if you want the history).
- Verify purses and squads on 9 Dec evening (trade window closes). Edit purses by clicking them on the admin screen. Edit squads in data/squads.json.

## Deploy on Render

- Build command: pip install -r requirements.txt
- Start command: uvicorn app.main:app --host 0.0.0.0 --port $PORT
- Commit data/players.json (or add python scripts/build_players.py to the build if the pdf is in the repo).
- Note: Render free tier restarts can wipe local disk. The snapshot keeps state across process restarts on the same disk, but for the event prefer a paid instance or keep the server running.
