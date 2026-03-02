# TESTCASE

## E2E inventory (`cypress/e2e/app.cy.js`)
1. `lands on dashboard after access`
2. `shows practice entry points`
3. `shows review entry points`
4. `uses correct form semantics for controls`
5. `keeps essential accessibility attributes on navigation and dialog`
6. `applies core design tokens from CSS variables`

## UI standards enforced by tests
- `label[for]` exists for key controls.
- Every non-hidden `input/select/textarea` has non-empty `name`.
- File/url/date/range attributes are correct where expected.
- Skip link and dialog/menu ARIA attributes are present.
- Core CSS design tokens exist on `:root`.

## Run sequence
1. `python -m http.server 8080`
2. `npm run test:e2e`

## If Cypress fails to launch
- Do not call `cypress run` directly.
- Use the wrapper command (`npm run test:e2e`) so `ELECTRON_RUN_AS_NODE` is sanitized.

## Contract tests (`npm run test:contracts`)
- `scripts/test-analysis-ingest-contract.js`
- `scripts/test-auth-contract.js`
- `scripts/test-feedback-get-auth.js`
- `scripts/test-students-api-contract.js`
- `scripts/test-student-signup-contract.js`

## Auth-specific checks
- Student sign-up rejects weak passwords and accepts compliant passwords.
- Student sign-up respects `ALLOW_STUDENT_SIGNUP` feature gate.
