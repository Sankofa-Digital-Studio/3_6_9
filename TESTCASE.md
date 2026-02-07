# TESTCASE.md

## Purpose
This file teaches the next developer how to run and extend tests for NSC Wizard v0.2.

---

## Prerequisites
1. Node.js 18+ installed.
2. A local static server (VS Code Live Server or `python -m http.server 8080`).

---

## Setup
1. Install dependencies:
   - `npm install`
2. Start a local server in the project root:
   - `python -m http.server 8080`
   - OR use VS Code Live Server on `index.html`

---

## Run Tests
- Headless: `npm run test:e2e`
- Interactive: `npm run test:e2e:open`

---

## Test Coverage (Current)
- Start view loads and shows core UI.
- Start Practice button opens Practice view and loads a question.
- Review view opens and shows cycle closure list.

---

## Standards for New Tests
1. Keep tests short and deterministic.
2. Avoid brittle selectors; prefer IDs (`#startPracticeBtn`).
3. One behavior per test.
4. Each test must reset state by visiting `/` first.
5. Never rely on real network calls.

---

## Recommended Next Tests
1. Lecturer mode unlocks and Save Order appears.
2. Error map panel shows for lecturer.
3. Analysis ingest saves and displays entries.
4. Focus mode hides non-practice panels.

---

## Troubleshooting
- If Cypress cannot connect:
  - Confirm the server is running on `http://localhost:8080`.
  - Update `baseUrl` in `cypress.config.js` if using another port.
- If tests fail due to data:
  - Ensure JSON packs exist in `data/topics/algebraic_equations/`.
