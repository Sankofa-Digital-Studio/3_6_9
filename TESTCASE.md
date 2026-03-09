# TESTCASE

## General UI suite
Spec: `cypress/e2e/app.cy.js`

Current checks:
1. dashboard loads after access
2. practice entry points render
3. review entry points render
4. form semantics stay intact
5. navigation and dialog accessibility attributes remain present
6. core design tokens remain present on `:root`

## Auth UX suite
Spec: `cypress/e2e/auth-ux.cy.js`

Current checks:
1. capture desktop and mobile auth screenshots
2. complete student login and logout
3. complete student signup and autologin
4. complete lecturer login and learner context load

## Manual premium lecturer checks
Run after Lecturer Overview changes:
1. verify Active Context shows learner, next task, expert toggle, and compact checklist
2. verify dominant CTA changes between no-attempt and existing-attempt learners
3. verify workflow rail states update after navigation and submissions
4. verify roadmap topic card opens exact Step Lab target
5. verify support handoff reopens latest attempt in Step Lab
6. verify expert metrics update after attempts and feedback publish

## Auth visual baseline flow
1. run target auth E2E
2. run matching target auth visual diff
3. update baseline only when the change is intentional
