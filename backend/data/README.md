# Training data

Keep evidence source material and model labels separate.

- training_template.csv documents the feature-table format.
- Put reviewed training data in backend/data/training.csv (ignored by Git by default).
- Do not commit real names, personal records, private messages, or unredacted source documents.
- The API inference schema deliberately rejects culprit IDs and guilt labels.

Each row represents one suspect in one fictional case. label=1 means that suspect is the authored solution for that case; all other suspects in the same case are label=0. Every case must have exactly one positive row. The trainer groups by case_id so suspects from one story cannot appear across both training and validation folds.

Feature columns are numeric values from 0 to 1:

| Column | Meaning |
|---|---|
| motive | Evidence-supported motive signal, not merely a character profile |
| opportunity | Evidence-supported access or physical opportunity |
| alibi | Strength of contradictions against the alibi (higher means more contradiction) |
| witness | Reliability-weighted witness evidence implicating the suspect |
| corroboration | Independent corroboration from separate evidence sources |

Do not create labels by applying a rule to the same feature columns. Labels must come from the known fictional solution, and features must be annotated independently. Keep a source ledger containing evidence provenance, confidence, rationale and annotator notes.
