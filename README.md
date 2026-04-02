# NSC Maths Sankofa Portal

Live maths coaching portal with student and lecturer flows backed by the Vercel dev runtime and Supabase APIs.

Primary runtime: `src/main.js` bootstraps `src/portal-app.js`. The legacy shell now lives in `rollback-app.js` as an archived rollback reference and is not the active portal entrypoint.

## Current scope
- Student auth with local sign-up guardrails.
- Lecturer auth with learner context switching.
- Diagnose, Step Lab, Roadmap, Support, and feedback publish loop.
- Lecturer Overview Pass A and Pass B premium workflow upgrades.
- Static `public/` output for prod-shaped Cypress and visual checks.
- Single Vercel API router to stay within Hobby deployment limits.

## Lecturer Overview Pass B
- Active Context block now carries role, learner, next-task chip, expert mode toggle, and compact workflow checklist.
- Overview keeps one dominant guided CTA based on learner state.
- Workflow rail persists as the explicit loop: `Context -> Baseline -> Review -> Diagnose -> Roadmap`.
- Roadmap topic cards deep-link into the weakest recorded Step Lab question for a topic, falling back to the first configured question.
- Support includes latest-attempt handoff back into Step Lab.
- Expert mode surfaces critic-loop metrics:
  - attempt-to-feedback time
  - first intervention time
  - handoff completion
  - 80% uplift
  - confidence gap
  - repeat burden

## Quick start
1. `npm install`
2. Create and fill `.env.local`
3. Apply `supabase/schema.sql`
4. Start live runtime: `npm run live`
5. Open `http://127.0.0.1:3000`

## Build and local review
- Live runtime: `npm run live`
- Static server: `python -m http.server 8080` from `public/`
- Refresh static output: `npm run build:public`

## Test order
Run checks after a logical screen or workflow pass is complete.

1. Live auth E2E: `npm run test:auth:e2e:live`
2. Live auth visual: `npm run test:auth:visual:live`
3. Build static output: `npm run build:public`
4. Prod auth E2E: `npm run test:auth:e2e:prod`
5. Prod auth visual: `npm run test:auth:visual:prod`

Important: do not run prod auth E2E and prod auth visual in parallel. The visual script reads the screenshots produced by the E2E run.

## Core scripts
- `npm run live`
- `npm run build`
- `npm run build:public`
- `npm run test:e2e`
- `npm run test:auth:e2e:live`
- `npm run test:auth:visual:live`
- `npm run test:auth:e2e:prod`
- `npm run test:auth:visual:prod`
- `npm run test:contracts`

## Runtime entry points
- App bootstrap: `src/main.js`
- Main portal orchestration: `src/portal-app.js`
- Step Lab module: `src/portal/step-lab.js`
- Auth storage helpers: `src/portal/auth-storage.js`
- Shared portal utils: `src/portal/utils.js`

## Archived rollback
- Legacy shell snapshot: `rollback-app.js`
- Status: archived for later review and rollback reference only
- Current implementation work should target the `src/portal/*` runtime and the `src/main.js -> src/portal-app.js` boot path




## Planning Pack
- Build spec: `PASS_C_BUILD_SPEC.md`
- Pilot plan: `V1_PILOT_PLAN.md`
- Word document pack: `output/doc/Pass_C_Planning_Pack.docx`
- Export script: `scripts/export_planning_docx.py`
- Diagnostics and provisioning monitor: `src/portal/health-monitor.js`
- Accordion controller: `src/portal/accordion.js`

## Question Bank
- Generated Paper 1 bank: `data/question_bank/`
- Topic generators: `scripts/question-bank/topics/*.js`
- Build question bank: `npm run build:questions`
- Validate question bank: `npm run test:questions`
- Contract and review notes: `QUESTION_BANK.md`

## Expanded Question Bank
- Generated expanded bank: `data/question_bank_expanded/`
- Expanded topic generators: `scripts/question-bank/expanded-topics/*.js`
- Build expanded bank: `cmd /c npm run build:questions:expanded`
- Validate expanded bank: `cmd /c npm run test:questions:expanded`
- Contract and review notes: `QUESTION_BANK_EXPANDED.md`
