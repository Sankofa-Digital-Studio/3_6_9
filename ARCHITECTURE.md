# ARCHITECTURE

## Current shape
- Runtime entry: `src/main.js` (imports legacy `app.js`).
- Legacy orchestrator: `app.js`.
- Extracted modules: `src/modules/*`, `src/ui/*`, `src/state/*`, `src/features/*`.
- Theme source: `src/tailwind.css` -> compiled `assets/tailwind.css`.

## Design token layer
Primary tokens are defined in `src/tailwind.css` under `:root`:
- typography tokens
- semantic surface/border/text/accent tokens
- radius/elevation/focus tokens

Rule: component classes should consume tokens, not raw color literals, unless intentionally one-off.

## Completed in this pass
- Added semantic UI token set and applied tokens to common components (`panel`, `chip`, `status`, `pill`, `cardStep`, `zone`, `problem`).
- Added Cypress runner wrapper (`scripts/run-cypress.js`) to sanitize environment and avoid Electron launch failure when `ELECTRON_RUN_AS_NODE=1`.
- Added Cypress support file (`cypress/support/e2e.js`).
- Expanded and stabilized E2E checks in `cypress/e2e/app.cy.js`.

## Architecture tasks (ordered)
1. Split remaining boot/wiring logic from `app.js` into `src/app/*`.
2. Continue replacing global state with explicit modules under `src/state/*`.
3. Add API contract tests for `api/*` routes.
4. Keep Cypress focused on UX + accessibility + token presence.
