# DEPLOYMENT

Log every production deployment here.

## 2026-02-13 - v0.7.2

Changes:
- Improved UI accessibility semantics in `index.html` (explicit labels, form names, ARIA metadata).
- Updated menu ARIA expanded-state behavior in `src/ui/menu.js`.
- Standardized theme/accessibility tokens in `src/tailwind.css` and rebuilt `assets/tailwind.css`.
- Expanded Cypress E2E suite for UI standards + accessibility checks.
- Refreshed all project documentation to reflect architecture and test strategy.

Why:
- Raise UI quality and keyboard/screen-reader baseline.
- Catch regressions in form semantics early.
- Keep architecture and QA docs aligned with the shipped app behavior.

Steps:
1. Build CSS (`npm run build:css`).
2. Run app smoke checks locally.
3. Run Cypress E2E suite.
4. Deploy preview and verify lecturer/student flows.

Verification:
- Dashboard, practice, and review flows are reachable after access gate.
- Menu button toggles `aria-expanded` and overlay `aria-hidden` correctly.
- Input/select/textarea controls retain expected labels and attributes.

Rollback:
- Revert commit containing v0.7.2 accessibility/theme/test changes and redeploy previous artifact.

## YYYY-MM-DD - vX.Y.Z

Changes:
-

Why:
-

Steps:
1.

Verification:
-

Rollback:
-
