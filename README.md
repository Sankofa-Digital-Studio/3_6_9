# NSC Wizard Local (v0.7.3)

Local-first HTML/CSS/JS app for NSC Algebra practice with lecturer workflows, data import, and optional serverless endpoints.

## Do design tokens help here?
Yes. This app has many repeated surfaces (`panel`, `chip`, `status`, `pill`, modal/menu layers). Design tokens reduce drift, make accessibility updates safer, and allow theme updates without touching each component rule.

## Design token implementation
Token source: `src/tailwind.css` (`:root`)
- typography: `--font-main`, `--font-display`
- surfaces: `--color-surface-1..3`, `--color-bg-base`
- borders: `--color-border-subtle`, `--color-border-strong`
- text/accent: `--color-text-main`, `--color-text-muted`, `--color-accent`
- radius/elevation/focus: `--radius-md`, `--radius-lg`, `--card-elevated`, `--focus-ring`

Mapped components:
- `.panel`, `.chip`, `.cardStep`, `.reBtn`, `.status`, `.pill`, `.zone`, `.problem`

## Run locally
- `python -m http.server 8080`
- Open `http://localhost:8080`

## Build styles
- `npm install`
- `npm run build:css`
- `npm run dev:css`

## Run tests
- E2E headless: `npm run test:e2e`
- E2E interactive: `npm run test:e2e:open`

Note: Cypress is launched through `scripts/run-cypress.js`, which unsets `ELECTRON_RUN_AS_NODE` before starting Cypress.

## Accessibility baseline
- Labels are explicitly connected to controls with `for` + `id`.
- Inputs/selects/textareas include `name` and relevant `aria-label` attributes.
- Primary dialogs and menu controls expose `aria` metadata.
- Skip link and visible focus ring are included for keyboard navigation.
- Motion is reduced under `prefers-reduced-motion`.
