# Future Development Storage Notes

The following code and assets are intentionally retained for future development but are not used by the current runtime entry (`src/main.js`):

- `app.js` legacy monolith UI runtime
- `src/live-dev.js` legacy API console shell
- `src/features/*` legacy feature modules from an older shell
- `src/ui/*` legacy modular UI helpers tied to the older shell

## Current production-facing path
- `index.html`
- `src/main.js`
- `src/portal-app.js`
- `src/portal/*`
- `api/*`
- generated static output in `public/`

## Current lecturer UX scope
- Active Context + workflow checklist
- guided overview CTA
- diagnose, Step Lab, roadmap, support loop
- roadmap deep-linking into exact Step Lab targets
- expert-mode critic-loop metrics
