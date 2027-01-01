# Pending work queue

Read this when the user asks **"what's next?"**. Answer with the top open item (and the rest
in order), then wait for the user's go-ahead. When a task's PR is merged, delete its row and mark its
plan file done. When a new task is agreed, add it here with a plan in `docs/plans/`.
This file must always exist, even when the queue is empty.

| # | Task | Plan | Branch | Status |
|---|---|---|---|---|
| 1 | Groundwork: note paths, unit tests, optional fields | [plan](plans/CHAT_FEATURES_PLAN.md) | `feat/note-pipeline` | planned |
| 2 | Totals in the newest success reply | [plan](plans/CHAT_FEATURES_PLAN.md) | `feat/useful-replies` | planned |
| 3 | Fix the category on the reply | [plan](plans/CHAT_FEATURES_PLAN.md) | `feat/quick-category` | planned |
| 4 | Ask "How much?" when the amount is missing | [plan](plans/CHAT_FEATURES_PLAN.md) | `feat/ask-missing-amount` | planned |
| 5 | One-tap buttons for frequent entries | [plan](plans/CHAT_FEATURES_PLAN.md) | `feat/quick-buttons` | planned |
| 6 | Answer questions in the chat | [plan](plans/CHAT_FEATURES_PLAN.md) | `feat/ask-questions` | planned |
| 7 | Edit or delete by talking, with Undo | [plan](plans/CHAT_FEATURES_PLAN.md) | `feat/edit-by-talking` | planned |
| 8 | Weekly summary in the chat | [plan](plans/CHAT_FEATURES_PLAN.md) | `feat/weekly-summary` | planned |
| 9 | Repeating entries with a due card | [plan](plans/CHAT_FEATURES_PLAN.md) | `feat/repeating-entries` | planned |
| 10 | Committee tracker | [plan](plans/CHAT_FEATURES_PLAN.md) | `feat/committee-tracker` | planned |
| 11 | Export to CSV (Excel) | [plan](plans/CHAT_FEATURES_PLAN.md) | `feat/export-csv` | planned |

Status values: `planned` → `in progress (PR #n)` → removed once merged.
