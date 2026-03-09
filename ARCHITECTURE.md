# ARCHITECTURE

## Runtime shape
- Entry: `src/main.js`
- Main UI controller: `src/portal-app.js`
- Focused helper modules under `src/portal/*`
- Single Vercel API entrypoint in `api/index.js` with route modules under `server/`
- Static publish step: `scripts/build-public-output.js` -> `public/`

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


