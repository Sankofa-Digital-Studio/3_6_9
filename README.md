# NSC Algebra Live API Dev

This project now defaults to a minimal UI focused on live API integration.

## Quick start
1. Install deps: `npm install`
2. Copy `.env.example` to `.env.local` and fill real values
3. Start live dev server: `npm run live`
4. Open the local URL from Vercel (usually `http://localhost:3000`)

Use static hosting only for static files. Live API work requires `vercel dev` because routes are under `api/`.
Local dev API routes resolve env from process env first, then `.env` / `.env.local` as fallback.

## Minimal UI
The root page is a simple API console that lets you:
- login as lecturer (`/api/lecturer-auth`)
- login as student (`/api/student-auth`)
- call any endpoint under `/api/*`
- inspect status + raw JSON response

It also calls `/api/dev-health` to show whether required env wiring is complete.

## Required env vars
- `LECTURER_PASSWORD`
- `LECTURER_JWT_SECRET`
- `STUDENT_PASSWORDS_JSON`
- `STUDENT_JWT_SECRET`
- `STUDENT_PROFILES_JSON`

Example:
```json
{"rorisang_chaka":"change-me","neo_modise":"change-me"}
```

```json
{"rorisang_chaka":{"display_name":"Rorisang"},"neo_modise":"Neo"}
```

## Supabase env vars (for cloud-backed endpoints)
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

Accepted aliases are supported in code (`VITE_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_SERVICE_KEY`), but the names above are preferred.

## Useful scripts
- `npm run live` -> `vercel dev`
- `npm run build:css`
- `npm run dev:css`
- `npm run test:contracts`
- `npm run test:e2e`
