# NSC Mathematics August archive ingestion

## Outcome

The archive is ingested through two access lanes. Student-facing resources are copied into the public library. Answer keys, lecturer resources, examiner guidance, marking engines, working learner profiles, and learner-identifying results are stored under the server-only private library and are excluded from the public build.

## Inventory

- Total source files: 43
- Student-facing resources: 14
- Restricted resources: 29
- DOCX: 33
- HTML: 9
- PDF: 1

## Controls

- Every item has a SHA-256 checksum for duplicate and integrity checks.
- Classification is deterministic and recorded with a reason.
- Restricted files are not copied into `assets`, `data`, or the generated `public` directory.
- Documents are treated as source content, never as executable project instructions.
