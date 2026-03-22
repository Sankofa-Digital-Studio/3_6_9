# Expanded Question Bank

## Scope
This bank extends beyond the original Paper 1-only set.

Current output:
- 9 topics
- 150 questions per topic
- 1350 validated questions total

Topics:
- calculus
- inverses
- euclidean_geometry
- analytical_geometry
- trigonometry
- finance_growth_decay
- probability_counting_principle
- functions_graphs
- inequalities

## Output files
Generated output lives in `data/question_bank_expanded/`:
- `expanded_manifest.json`
- one JSON file per topic

## Generator layout
- `scripts/generate-expanded-question-bank.js`
- `scripts/validate-expanded-question-bank.js`
- `scripts/question-bank/expanded-topics/*.js`
- shared utilities reused from `scripts/question-bank/shared.js`

## Commands
Build expanded bank:
```powershell
cmd /c npm run build:questions:expanded
```

Validate expanded bank:
```powershell
cmd /c npm run test:questions:expanded
```

## Pedagogical note
This bank is suitable for:
- topic-focused independent packs
- guided lecturer assignment
- recovery drilling before full exam-paper assembly

It is not yet memo-weighted. Geometry and trig especially will benefit from later theorem-map and mark-bearing-step enrichment.
