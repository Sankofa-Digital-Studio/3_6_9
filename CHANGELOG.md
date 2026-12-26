# 369 changes

## Unreleased

## v0.1.0-dev.1

- Practise quadratic equations offline at /pilot/quadratic-equations.html. Save encrypted progress only by choice.
- Review first answers with the Sankofa visual template library. The warm-up is excluded from the two independent solutions needed for lecturer review.
- Keep intake outside the web build. Use synthetic files only for automated checks.
- Verify with npm run build, node --test scripts/test-public-output.js scripts/test-quadratics-pilot.mjs, node scripts/test-pilot-offline.mjs and python tools/private-intake/test_intake.py. Set CHROME_PATH to a local Chrome executable outside Windows.
- The Apache 2.0 component and license come from Sankofa-Digital-Studio/sankofa-visual-template-library, templates/assessment-evidence. Refresh via node scripts/sync-assessment-evidence.mjs PATH_TO_CHECKOUT and review the public digest before building. Bump the service worker cache version when shell files change.
