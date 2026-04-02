# DEPLOYMENT

Log production-shaping releases and verification here.

## Runtime contract
- Primary app: `src/main.js` -> `src/portal-app.js`
- Archived rollback app: `rollback-app.js`
- Build, test, and deploy notes below assume the portal runtime is the live target unless a rollback review explicitly says otherwise.

## 2026-03-09 - Lecturer Overview Pass B

Changes:
- Added premium lecturer Active Context treatment with compact checklist and next-task chip.
- Added workflow rail state for `Context -> Baseline -> Review -> Diagnose -> Roadmap`.
- Added roadmap topic deep links into the weakest recorded Step Lab question per topic.
- Added support handoff back into Step Lab.
- Added expert-mode critic-loop metrics in overview.
- Rebuilt static `public/` output and reran auth E2E and visual checks for live and prod targets.
- Replaced the legacy Vercel `builds` config with `buildCommand` + `outputDirectory` so local and hosted builds use the current config path.
- Moved route handlers out of `api/` so Vercel deploys one routed function instead of hitting the Hobby function-count limit.
- Removed the legacy `vercel-build` package script and added a cross-platform CSS build wrapper so Vercel no longer double-builds and local builds stay free of Browserslist warning noise.

Why:
- Reduce lecturer decision friction.
- Make the coaching loop explicit instead of implied.
- Turn roadmap and support from read-only views into action surfaces.
- Give expert users session-level loop quality signals.

Verification:
1. `npm run build:public`
2. `npm run test:auth:e2e:live`
3. `npm run test:auth:visual:live`
4. `npm run test:auth:e2e:prod`
5. `npm run test:auth:visual:prod`

Result:
- live auth E2E: pass
- live auth visual: pass
- prod auth E2E: pass
- prod auth visual: pass

Notes:
- Prod visual diff must be run after prod auth E2E so the current screenshots exist.
- Local Vercel review should use `npm run live`.

Rollback:
- Revert the Lecturer Overview Pass A/B UI changes in `index.html` and `src/portal-app.js`, rebuild `public/`, and redeploy the previous working artifact.

## 2026-03-30 - Portal Runtime Primary Decision

Changes:
- Declared the portal runtime as the primary application path in the docs.
- Marked `rollback-app.js` as archived rollback code for later review.
- Aligned deployment notes to treat `src/main.js -> src/portal-app.js` as the live target.

Why:
- Remove ambiguity between the active portal and the legacy shell.
- Keep rollback material available without treating it as the source of truth.
- Reduce the risk of future docs or release notes reviving the wrong runtime.

Verification:
- Docs-only update; no build or runtime verification required.

Result:
- Portal runtime remains the active deployment target.
- `rollback-app.js` is documented as rollback-only and deferred from the active product path.




