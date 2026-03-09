# AI_PIPELINE

## Goal
Provide short, safe, actionable maths feedback while keeping auth, learner context, and lecturer publish controls explicit.

## Pipeline
1. Student or lecturer submits work or feedback context.
2. Backend validates auth and payload.
3. Analysis or feedback is generated or retrieved.
4. Result is stored and surfaced in Support and overview surfaces.

## Frontend quality gate before ingest-facing changes
- Keep lecturer actions token-protected.
- Keep learner context explicit in Active Context.
- Preserve the lecturer coaching loop: overview, Step Lab, support, diagnose, roadmap.
- Run auth E2E and auth visual checks after UI changes affecting login or lecturer context.
- Run general Cypress UI checks after structural or accessibility changes.

## Endpoint baseline
- `POST /api/analysis-ingest` requires lecturer auth.
- `POST /api/feedback-save` requires lecturer auth.
- `GET /api/feedback-get` must respect current viewer auth rules.

## Security baseline
- Never expose provider keys in browser code.
- Keep learner context server-verified.
- Keep only minimum student-identifying data in UI logs and automation output.
