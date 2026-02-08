# NSC Wizard Local (v0.5)

Local-first HTML+CSS+JS app:
- Organogram (Algebra spine -> Paper 1/2)
- Topic packs (JSON)
- Cycle playlist (JSON)
- 3 badges: Accuracy / Stability / Confidence
- Lecturer mode: same URL with &lecturer=1 (local password)
- Local storage per student (no backend)
- v0.2 UI uses Tailwind CDN + minimal custom CSS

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
SANKOFA____
Change in app.js -> LOCAL_LECTURER_PASSWORD

## AI pipeline
See AI_PIPELINE.md for the minimal Supabase + AI analysis pipeline, prompt template, and scaling notes.

## Tests
See TESTCASE.md for Cypress setup and e2e steps.

## Git progression (recommended commits)
1) chore: scaffold ui + splash
2) feat: organogram view + packs loader
3) feat: wizard drag/tap + lecturer save order
4) feat: cycle view + 3 badges + readiness
5) feat: export + CBT notes

Next evolution: Supabase publishing for feedback + persistence across devices.

## Production note (Tailwind CDN)
This build uses the Tailwind CDN for speed in v0.2. Browsers warn that `cdn.tailwindcss.com` is not for production.
For production, install Tailwind via PostCSS or the Tailwind CLI and build a static CSS file.

## PDF import
Lecturer mode includes a PDF import panel. Because there is no PDF parsing library in v0.2, you should copy/paste extracted text (from your PDF viewer or a separate extractor). Imports are stored locally and can be promoted to the Lesson Bank or Assessment Bank.

## Tailwind build pipeline
This app no longer uses the Tailwind CDN. Build the CSS locally:

1. Install dependencies:
   npm install
2. Build CSS (one-off):
   npm run build:css
3. Dev watch mode:
   npm run dev:css

The compiled file is `assets/tailwind.css` and is referenced by `index.html`.

## PDF text extractor (optional)
You can extract text from a PDF locally and paste it into the PDF import panel:

- Plain text:
  npm run pdf:extract -- "path/to/file.pdf" > output.txt

- JSON:
  node scripts/extract_pdf.js "path/to/file.pdf" --json > output.json

## Serverless (Vercel) + Supabase env vars
Set these in Vercel Project Settings → Environment Variables:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `LECTURER_PASSWORD`
- `LECTURER_JWT_SECRET` (optional; defaults to password)
