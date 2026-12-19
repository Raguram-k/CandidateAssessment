# One-time import of an existing question bank

An existing question bank can be brought in once by mapping each source row to the new model:

| Source field | New model |
| --- | --- |
| Question type (any case) | Section: Technical to TECH, SQL to SQL, Aptitude to APT |
| Programming language | Language (Technical only) |
| Set number | QuestionSet.SetCode |
| Question number | Question.QuestionNo |
| Question text | QuestionVersion.Text |
| Options A to D | QuestionOption A to D |
| Answer | Marks the option whose trimmed text matches; no match or several matches go to a fix-up list |
| Status | active to Active, retired to Retired |

Export to the new Excel import template, then import through the app so the normal validation runs.
