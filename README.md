# NSC Wizard (v0.7.3)

Production HTML/CSS/JS app for NSC Algebra practice with lecturer workflows, data import, and serverless endpoints.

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
- Run with serverless routes enabled: `vercel dev`
- Open the URL printed by Vercel (typically `http://localhost:3000`)

Static hosting (for example `python -m http.server`) is not sufficient for production flows because `/api/*` routes are required (student/lecturer auth, student roster, cloud feedback, analysis ingest).

## Required environment variables (production)
- `LECTURER_PASSWORD`
- `LECTURER_JWT_SECRET`
- `STUDENT_PASSWORDS_JSON` (map of `student_code -> password`)
- `STUDENT_JWT_SECRET`
- `STUDENT_PROFILES_JSON` (map of `student_code -> {display_name}` or string display name)

Example:
```json
// STUDENT_PASSWORDS_JSON
{"rorisang_chaka":"change-me","neo_modise":"change-me"}
```
```json
// STUDENT_PROFILES_JSON
{"rorisang_chaka":{"display_name":"Rorisang"},"neo_modise":"Neo"}
```

## Optional (cloud persistence via Supabase)
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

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
