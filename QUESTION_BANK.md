# Paper 1 Question Bank

## Scope
The Paper 1 bank is generated from a modular content pipeline, not maintained as one hand-written JSON blob.

Current output:
- 8 topics
- 150 questions per topic
- 1200 validated questions total

Topics:
- algebra
- functions
- logarithms
- exponentials
- finance
- probability
- number_patterns
- series

## Source stack
The generator intentionally combines:
- existing JSON teaching assets:
  - `data/mastery_blueprint.json`
  - `data/tasks_bank.json`
  - `data/error_map.json`
  - `data/lesson_bank.json`
- uploaded HTML support and lesson assets under `assets/library/uploads`
- uploaded exam-paper support assets under `assets/library/war_room_math_nsc`

The generated files keep `sourceRefs` for provenance.

## Output files
Generated output lives in `data/question_bank/`:
- `paper1_manifest.json`
- `algebra.json`
- `functions.json`
- `logarithms.json`
- `exponentials.json`
- `finance.json`
- `probability.json`
- `number_patterns.json`
- `series.json`

## Record contract
Each question record includes:
- `id`
- `paperId`
- `topicId`
- `topicTitle`
- `subskill`
- `difficulty`
- `marks`
- `calculatorAllowed`
- `prompt`
- `context`
- `learningIntent`
- `decoder`
- `whyThisPath`
- `examinerFocus`
- `methodPath`
- `successChecks`
- `commonTraps`
- `cbtFrame`
- `recoveryDrills`
- `expectedOutcome`
- `sourceRefs`
- `sourceEvidence`

This is deliberate: the bank is designed for self-directed support, not just assessment prompts.

## Generator layout
Implementation is modular:
- `scripts/generate-question-bank.js`
- `scripts/validate-question-bank.js`
- `scripts/question-bank/shared.js`
- `scripts/question-bank/source-catalog.js`
- `scripts/question-bank/topics/*.js`

Each topic owns its own generator module.

## Commands
Build the bank:
```powershell
npm run build:questions
```

Validate the bank:
```powershell
npm run test:questions
```

## Step Lab integration
- `data/question_bank_catalog.json` is the bridge catalog used by the portal.
- `src/portal/question-bank-provider.js` loads the catalog first, then lazily loads generated topic payloads when Step Lab needs them.
- `src/portal/step-lab.js` consumes normalized generated questions through the same selector surface as blueprint questions.
- `server/question-bank.js` lets `/api/step-assessment-submit` score generated-bank questions by normalizing `methodPath` into `correct_order`.
- Overlapping topic ids such as `algebra` prefer the generated bank in Step Lab selectors, while legacy blueprint question ids still reopen correctly from older attempts.

## Curated overlay
- `data/question_bank_curated.json` is the lecturer-published overlay for reviewed and approved questions.
- `src/portal/question-bank-panel.js` gives lecturers a support-side review, variant, and publish workflow.
- `server/question-bank-repository.js` merges curated questions into the local overlay file.
- `server/question-bank-publish.js` is the local lecturer-authenticated publish route.
- Curated records are surfaced ahead of generated records for the same topic, so lecturer-approved variants can steer Step Lab without mutating the generated source files.
- Moderation now supports `draft`, `reviewed`, `approved`, `published`, and `archived` states with review/source filters in the lecturer panel.
- The lecturer panel now includes side-by-side generated-vs-curated diffs, quality signals, duplicate-prompt warnings, and local pack assembly for `baseline`, `recovery`, and `cycle_closure` packs.
- Curated pack metadata is stored in `data/question_packs_curated.json` through `server/question-pack-save.js`.
- Shared pack eligibility and assembly rules live in `src/portal/question-pack-rules.js`.
- Step Lab now resolves saved lecturer packs first and falls back to rule-built suggested packs when no saved pack exists for the selected `topic + task type`.
- The Step Lab question selector is therefore pack-scoped rather than topic-wide for generated/curated bank topics.
- Suggested packs are now adaptive, not static: recent topic attempts, score trend, failure streak, missing-step evidence, leakage evidence, and comfort confidence all shape question ranking.
- Step Lab now exposes a plain-language pack assignment reason so the pack does not feel arbitrarily chosen.

## Mobile and print pass
- Recent Slice 1 to current-slice surfaces were simplified for mobile without removing behavior.
- The active tab now prints as a clean paper artifact:
  - accordion content expands for the current visible section
  - on-screen controls are hidden
  - input and textarea borders are removed so students print content, not working lines

## Pedagogical position
This bank is strong enough for:
- baseline packs
- guided recovery packs
- independent drill packs
- topic-specific rehearsal before cycle closure

It is not yet the final memo-driven bank.
Remaining upgrade path:
1. ingest more exam-paper questions and memos
2. attach richer mark-bearing step metadata
3. add question-family difficulty calibration from live student performance
4. calibrate adaptive pack assembly with live pilot evidence so ranking weights reflect real learner improvement, not only rule-based heuristics
