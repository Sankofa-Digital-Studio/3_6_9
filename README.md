# NSC Maths Sankofa Portal (Live API)

Mobile-first portal with live backend flows for:
- learning (lessons + tasks)
- feedback (student view + lecturer publish flow)
- resources (library manifest browser)
- progress tracking (Supabase-backed)
- comfort mapping (topic readiness + confidence)
- step-order assessment engine (compact select-based capture)
- roadmap generation (rescue-to-distinction progression)

## Auth UX baseline
- Student code is auto-populated per device context and treated as read-only on login.
- Password fields include show/hide and saved-password autofill controls.
- Submit buttons stay disabled until required form fields are complete.
- Student sign-up password policy: at least 8 chars, uppercase, lowercase, number, and symbol.
- Optional "remember password on this device" is available for student and lecturer login forms.

## Quick start
1. Install dependencies: `npm install`
2. Copy env template: `cp .env.example .env.local`
3. Fill real values in `.env.local` (no placeholders)
4. Apply DB schema in Supabase SQL editor: `supabase/schema.sql`
5. Start live dev server: `npm run live`
6. Open local URL (usually `http://localhost:3000`)

## Live readiness check
- `GET /api/dev-health?deep=1`
- Expected: `"ok": true`
- This verifies:
  - required auth env vars
  - Supabase env vars
  - placeholder secret detection
- required table availability, including `learning_progress`
  - `student_comfort`
  - `step_attempts`

## Full live smoke test
After `npm run live`, run:

`npm run test:live`

Smoke test covers:
- auth endpoints (`/api/lecturer-auth`, `/api/student-auth`)
- student and lecturer bootstrap endpoints
- learning and resources APIs
- progress save/list
- comfort save/list
- step assessment submit/list
- roadmap generation
- feedback and analysis read paths

Optional:
- set `LIVE_BASE_URL` if your dev URL is not `http://127.0.0.1:3000`
- set `LIVE_STUDENT_CODE` to force a specific student in smoke tests

## Core APIs
- `GET /api/dev-health?deep=1`
- `POST /api/lecturer-auth`
- `POST /api/student-auth`
- `POST /api/student-signup` (local dev account creation)
- `GET /api/students-list`
- `GET /api/students-me`
- `GET /api/learning-content`
- `GET /api/resources-list`
- `GET /api/portal-student`
- `GET /api/portal-lecturer`
- `GET /api/mastery-blueprint`
- `POST /api/comfort-save`
- `GET /api/comfort-list`
- `POST /api/step-assessment-submit`
- `GET /api/step-attempts-list`
- `GET /api/roadmap`
- `POST /api/progress-save`
- `GET /api/progress-list`
- `POST /api/feedback-save`
- `GET /api/feedback-get`
- `GET /api/analysis-list`

## Environment variables
Required:
- `LECTURER_PASSWORD`
- `LECTURER_JWT_SECRET`
- `STUDENT_PASSWORDS_JSON`
- `STUDENT_JWT_SECRET`
- `STUDENT_PROFILES_JSON`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

Accepted aliases (still supported):
- `SUPABASE_SERVICE_KEY`
- `SUPABASE_SECRET_KEY`
- `VITE_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_URL`

## Scripts
- `npm run live` -> `vercel dev --yes`
- `npm run test:live` -> end-to-end live API smoke test
- `npm run test:contracts` -> API contract checks
- `npm run test:e2e` -> Cypress headless
- `npm run test:e2e:open` -> Cypress interactive


## Local sign-up flow
- Student self-sign-up is available in local/dev via `POST /api/student-signup`.
- New accounts are saved in `storage/dev-students.json` and can immediately sign in via `POST /api/student-auth`.
- Password policy is enforced in frontend and backend: `8+ chars`, `uppercase`, `lowercase`, `number`, and `symbol`.
- Control sign-up availability with `ALLOW_STUDENT_SIGNUP` (`true`/`false`). Default behavior is enabled outside production and disabled in production when unset.
- In production, keep managed student records in environment vars/DB and keep sign-up disabled unless explicitly needed.
