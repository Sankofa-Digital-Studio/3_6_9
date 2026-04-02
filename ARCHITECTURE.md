# ARCHITECTURE

## Runtime shape
- Entry: `src/main.js`
- Main UI controller: `src/portal-app.js`
- Focused helper modules under `src/portal/*`
- Single Vercel API entrypoint in `api/index.js` with route modules under `server/`
- Static publish step: `scripts/build-public-output.js` -> `public/`

## Primary app decision
The active application is the portal runtime:
- `src/main.js` is the entry bootstrap
- `src/portal-app.js` is the primary orchestrator
- `rollback-app.js` is archived rollback code and should not be treated as the live product surface

This decision keeps future modularization centered on the runtime that currently powers the portal and the existing Cypress coverage.

## Lecturer coaching loop
The premium lecturer workflow is now modeled explicitly in UI state:
1. Context
2. Baseline
3. Review
4. Diagnose
5. Roadmap

This loop is rendered in two places:
- persistent compact checklist in Active Context
- full workflow rail under the tabs

## Major frontend responsibilities in `src/portal-app.js`
- auth/session orchestration
- learner context loading
- overview CTA resolution
- workflow rail and checklist state
- diagnose and comfort mapping
- Step Lab submission and feedback routing
- roadmap rendering and weakest-question Step Lab deep-linking
- support handoff back into Step Lab
- expert mode critic-loop metrics

## Premium lecturer instrumentation
Current expert-mode metrics are session-based and tied to lecturer workflow behavior:
- first intervention time after learner context load
- support handoff completion rate
- attempt-to-feedback time
- pass-rate uplift from the session baseline

These are lightweight frontend metrics intended to validate workflow quality before deeper analytics move server-side.

## Verification architecture
Two runtime shapes are intentionally tested:
- live Vercel dev runtime on `127.0.0.1:3000` via the single `api/index.js` router
- static `public/` output on `127.0.0.1:8080`

Auth visuals are screenshot-diffed per target after the corresponding auth E2E run produces screenshots.

## Next technical cleanup
1. Split more orchestration out of `src/portal-app.js`.
2. Persist critic-loop metrics in a deliberate analytics layer if they graduate from UI-only instrumentation.
3. Add targeted E2E coverage for lecturer roadmap deep links and support handoff completion.
4. Keep documentation and build notes aligned with the portal runtime so rollback code stays explicitly archived rather than accidentally revived.




## Planning Artifacts
- Pass C planning source: `PASS_C_BUILD_SPEC.md`
- Pilot planning source: `V1_PILOT_PLAN.md`
- Word planning pack: `output/doc/Pass_C_Planning_Pack.docx`

## Pass C Modular Foundations
- Diagnostics and provisioning logic should live in focused modules under `src/portal/*`.
- Reusable interaction primitives should be extracted before large UI redesign slices land in `src/portal-app.js`.

## Question Bank Architecture
- Generator entry: `scripts/generate-question-bank.js`
- Validator: `scripts/validate-question-bank.js`
- Shared generator helpers: `scripts/question-bank/shared.js`
- Source catalog: `scripts/question-bank/source-catalog.js`
- Per-topic generators: `scripts/question-bank/topics/*.js`
- Generated output: `data/question_bank/*.json`
- Runtime bridge catalog: `data/question_bank_catalog.json`
- Frontend provider: `src/portal/question-bank-provider.js`
- Server locator: `server/question-bank.js`

Each topic generator is isolated so Paper 1 coverage can expand without adding more logic to the portal runtime.
Step Lab now uses the catalog/provider path so generated-bank topics can be selected and scored without hardcoding question sets inside `src/portal-app.js`.

## Expanded Question Bank Architecture
- Generator entry: `scripts/generate-expanded-question-bank.js`
- Validator: `scripts/validate-expanded-question-bank.js`
- Topic modules: `scripts/question-bank/expanded-topics/*.js`
- Generated output: `data/question_bank_expanded/*.json`

This bank is intentionally separate from the original Paper 1 manifest so additional topic families can grow without destabilizing the existing portal bank.

## Curated Question Overlay
- Curated lecturer variants live in `data/question_bank_curated.json`.
- The lecturer review/editor surface is `src/portal/question-bank-panel.js`.
- Local publish writes through `server/question-bank-publish.js` and `server/question-bank-repository.js`.
- `src/portal/question-bank-provider.js` overlays curated questions ahead of generated-bank questions.
- `server/question-bank.js` resolves curated questions first so Step Lab submission and feedback follow the lecturer-approved variant when one exists.
- Curated moderation now supports `draft`, `reviewed`, `approved`, `published`, and `archived` states with source/review filters.
- Generated-vs-curated diffing, duplicate-prompt warnings, and quality/readiness signals now live inside the lecturer moderation surface.
- Curated pack assembly persists to `data/question_packs_curated.json` through `server/question-pack-repository.js` and `server/question-pack-save.js`.
- Shared pack eligibility, scoring, and suggestion logic lives in `src/portal/question-pack-rules.js`.
- `src/portal/step-lab.js` and `src/portal-app.js` now consume saved lecturer packs first, then suggested packs derived from the shared rules when no saved pack exists.
- Suggested packs are ranked against live learner evidence already in the portal state: recent topic attempts, score trend, failure streak, missing-step signals, leakage signals, and comfort confidence.
- `Step Lab` surfaces the current pack assignment reason so the lecturer and learner can see why the system chose a support-leaning, balanced, or stretch-oriented pack.

## Mobile and Print Layer
- The recent command surfaces (`Overview`, `Diagnose`, `Step Lab`, and `Support / Question Bank`) use a mobile-density layer in `index.html` without changing application behavior.
- Print output is CSS-driven for the active visible tab:
  - accordion panels expand for the visible section
  - live controls and buttons are hidden
  - input and textarea borders are removed so printed output reads as clean paper content
