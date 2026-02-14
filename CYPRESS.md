# Cypress E2E Guide

## Why Cypress was failing
Root cause: environment variable `ELECTRON_RUN_AS_NODE=1` caused Cypress Electron startup failures (`--smoke-test` / `--ping` errors).

## Fix applied
- Added `scripts/run-cypress.js` to launch Cypress with `ELECTRON_RUN_AS_NODE` removed.
- Updated scripts:
  - `npm run test:e2e` -> `node scripts/run-cypress.js run`
  - `npm run test:e2e:open` -> `node scripts/run-cypress.js open`
- Added support file: `cypress/support/e2e.js`

## Run
1. `python -m http.server 8080`
2. `npm run test:e2e`

## Spec
- `cypress/e2e/app.cy.js`

## Tests currently executed
1. `lands on dashboard after access`
2. `shows practice entry points`
3. `shows review entry points`
4. `uses correct form semantics for controls`
5. `keeps essential accessibility attributes on navigation and dialog`
6. `applies core design tokens from CSS variables`

## Latest result
- Status: PASS
- Passed: 6
- Failed: 0
