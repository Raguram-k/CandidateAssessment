# One-time import of an existing question bank

An existing question bank can be brought in once by mapping each source row to the new model:

| Source field | New model |
| --- | --- |
| Question type (any case) | Section: Technical to TECH, SQL to SQL, Aptitude to APT |
| Programming language | Language (Technical only) |
| Set number | QuestionSet.SetCode, generated: language or section prefix + S + number (Java set 1 is JS1; prefixes J, P, JSC, C, CPP, SQL, APT) |
| Question number | Question.QuestionNo; shown with the set code as a question code (JS1Q1) |
| Question text | QuestionVersion.Text |
| Options A to D | QuestionOption A to D |
| Answer | a to d (or 1 to 4) marks that option; otherwise the option whose trimmed text matches. No match or several matches are reported as row errors |
| Status | active to Active, retired to Retired |

Export to the new Excel import template, then import through the app so the normal validation runs.
