# AI_PIPELINE.md

## Goal
Minimal, safe AI feedback pipeline that works on Supabase Free and teaches the lecturer how to write efficient prompts and deliver quality feedback.

---

## 1) Minimal Pipeline (Supabase Free)

### Flow
1. Student submits work in app (or lecturer uploads).
2. App calls a Supabase Edge Function with a short payload.
3. Edge Function calls OpenAI API and stores result in `analysis` table.
4. App fetches analysis and displays it.

### Why this fits Free tier
- Keep prompts short (under 800 tokens total).
- Keep responses short (under 200 tokens).
- Batch multiple questions in one request when possible.
- Cache results so you do not re-run analysis on the same submission.

### Supabase tables (minimal)
- `submissions`
  - `id`, `student_id`, `cycle_id`, `question_id`, `work_text`, `created_at`
- `analysis`
  - `id`, `submission_id`, `student_id`, `cycle_id`, `question_id`, `analysis`, `score`, `tags`, `visible`, `created_at`

### Edge Function skeleton
- Validate input
- Check for existing analysis
- Call OpenAI API
- Save analysis

---

## 2) Prompt Template (Accurate + Efficient)

### System
You are a math lecturer who gives calm, structured feedback. You reinforce correct order and steps. You do not add new methods. You keep feedback short.

### User
Student work:
<WORK>

Correct method order:
<ORDER>

Rubric (out of 10):
- Step order (4)
- Algebra accuracy (4)
- Check/domain (2)

Return JSON:
{
  "analysis": "...",
  "score": 0-10,
  "tags": ["pattern_key"],
  "next_step": "..."
}

### Lecturer notes
- Use max 6 sentences.
- Name only the first 1-2 errors.
- Praise one thing before corrections.

---

## 3) Scaling Without Breaching Limits

### Batching strategy
- Combine 3-5 short submissions per request.
- If any submission is long, send it alone.

### Caching strategy
- Hash: student_id + question_id + work_text
- If the same hash exists, do not re-run AI.

### Rate control
- Add a 1-2 second delay between requests.
- Use a queue if the lecturer uploads many at once.

---

## 4) Manual Lecturer Analysis (No AI)

### Quick checklist
1. Restate the order of steps.
2. Mark first error point.
3. Show the correct next step only.
4. Ask one question to verify understanding.
5. End with a short positive note.

### Example (short)
- Praise: “Good setup.”
- Fix: “You skipped the domain check.”
- Next step: “State x > 1 first.”
- Question: “Which term forces x > 1?”

---

## 5) Analysis Import Format (App)

You can import analysis from other tools with this JSON format:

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

---

## 6) Current App Endpoint (Analysis Ingest)
The app already ships with a serverless endpoint you can call after running AI elsewhere:
- `POST /api/analysis-ingest` (lecturer token)

Payload:
```
{ "items": [ ...analysis objects... ] }
```

This writes into the `analysis` table and keeps the UI in sync.

---
## 7) When to Move to Pro
- More than ~1,000 AI analyses per month
- Large submissions (long text or images)
- Need always-on functions (no project sleep)

---

## 8) Security Rules
- Never put API keys in the browser.
- Only Edge Functions call OpenAI.
- Log minimal student data.

