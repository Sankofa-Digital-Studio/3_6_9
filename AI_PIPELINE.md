# AI_PIPELINE

## Goal
Provide short, safe, actionable math feedback while keeping infrastructure cost low and privacy controls explicit.

## Pipeline
1. Student/lecturer submission enters app.
2. Backend function validates payload and auth.
3. AI analysis is generated (or cache hit is returned).
4. Result is stored and surfaced in review panels.

## Quality controls
- Keep prompts concise and deterministic.
- Require JSON output with stable keys.
- Store provenance metadata (`studentId`, `cycleId`, `questionId`, timestamp).
- Reject malformed analysis payloads before persistence.

## Frontend quality gate before ingest
- Verify UI controls used for ingest are properly labeled and attributed.
- Ensure lecturer actions remain token-protected.
- Run Cypress suite after ingest UI changes (`npm run test:e2e`).

## Suggested JSON contract
```json
[
  {
    "studentId": "rorisang",
    "cycleId": "cycle_demo_v1",
    "questionId": "L1",
    "analysis": "Short feedback here.",
    "score": 7,
    "tags": ["log_domain"],
    "visible": true,
    "ts": "2026-02-07T10:00:00Z"
  }
]
```

## Endpoint
- `POST /api/analysis-ingest` (lecturer token required)

## Security baseline
- Never expose provider API keys in browser code.
- Keep ingest auth server-verified.
- Log only minimum student-identifying data needed for pedagogy.
