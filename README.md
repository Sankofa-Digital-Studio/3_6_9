# NSC Wizard Local (v0.1)

Local-first HTML+CSS+JS app:
- Organogram (Algebra spine -> Paper 1/2)
- Topic packs (JSON)
- Cycle playlist (JSON)
- 3 badges: Accuracy / Stability / Confidence
- Lecturer mode: same URL with &lecturer=1 (local password)
- Local storage per student (no backend)

## Run locally
Because fetch() cannot read local files from file:// in many browsers, use a tiny local server:

### Option A: VS Code Live Server
- Install "Live Server"
- Right-click index.html -> Open with Live Server

### Option B: Python server
python -m http.server 8080
Open: http://localhost:8080

## URL params
- ?student=rorisang
- ?cycle=cycle_demo_v1
- ?topic=logs_pack_01
- ?lecturer=1  (then click Lecturer button)

## Lecturer password (local build)
SANKOFA2026
Change in app.js -> LOCAL_LECTURER_PASSWORD

## Git progression (recommended commits)
1) chore: scaffold ui + splash
2) feat: organogram view + packs loader
3) feat: wizard drag/tap + lecturer save order
4) feat: cycle view + 3 badges + readiness
5) feat: export + CBT notes

Next evolution: Supabase publishing for feedback + persistence across devices.
