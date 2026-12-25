# Case study: making an AI-connected workspace safe to grow

A short account of one production problem, from diagnosis to release, in December 2026.

## My role

I initiated and led the development of AI Workflow Platform, defining product requirements, prioritizing functionality, evaluating architectural decisions and managing testing and production releases. I used AI-assisted engineering tools to accelerate implementation and debugging while maintaining responsibility for product direction, quality assurance and deployment decisions.

## The situation

One person runs their projects and tasks in AI Workflow Platform and changes them from three places: the website, ChatGPT and Claude. All of it lived in a single JSON document.

An audit found that the document had reached 97.4% of its size limit. At that size the website could also fail to save, while the assistants kept working.

## What had to stay true

- No record, link or date could change or disappear.
- ChatGPT and Claude had to keep working without being set up again.
- Every step needed a way back, including for edits made after it.
- No new paid services.

## The decisions

| Question                     | Decision                                                                                                      | Trade-off                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Fix the limit or the design? | Both. Raise the limit first, which bought about two weeks, then replace the storage                           | Two releases instead of one                                          |
| How to store records?        | One row per record, holding the record exactly as it was                                                      | Less tidy than fully split columns, but nothing had to be translated |
| When to switch?              | Release a backend that works with both storages first, then switch in one transaction                         | More code for a while, and a much smaller risky step                 |
| How to know it worked?       | The database rebuilds the old document from the new rows and compares them. Any difference cancels the switch | Saving waits while the comparison runs, about half a second          |
| What if it goes wrong later? | A rollback that rebuilds the document, including newer edits                                                  | It works only while the data fits the old limit                      |

## The result

- 956 records moved in 0.53 seconds. Every one was identical afterwards.
- The median database save went from 921 ms to 88 ms, about 90% less, measured on 27 saves before and 22 after. These were everyday edits, not a controlled test.
- Loading the whole workspace became slower, from about 376 ms to 515 ms. That was expected, and it is why incremental sync came next.

[All measurements and how they were taken](PERFORMANCE.md).

## What it taught

- **Check the free plan.** The hosting plan had no automatic backups. A daily backup that restores itself into an empty database came before any change to the data.
- **Test with a real copy.** Rehearsals on a private copy of the real data answered questions that sample data could not, such as how far a rollback stays possible.
- **Report what got worse.** One slower number, stated plainly, set the priority for the next release.
- **Let the old and new versions overlap.** Clients update at different times. Each release worked with the version before it.

## What came next

Two releases followed on December 24, 2026, both made possible by the new storage:

- **Incremental sync.** An open website now asks only for what changed. A check with nothing new is about 0.24 KB in production, where it used to download 784 KB, compressed. That is measured on 56 checks and 22 full downloads. Separate edits combine without a question.
- **Version history and recovery.** From that day on, every change is recorded with its earlier values, for 180 days, and deleted records for one year. The owner can undo one edit or bring back one deleted record without restoring a backup.

Both went out with some checks still open, such as a physical iPhone. They are [listed as not performed](STATUS.md#not-checked), not as passed.

Clearer overdue rules and a time zone setting were released the same day. The first unattended backup and job automation on this version passed on December 25.

The first production workflow followed on December 25, 2026. An assistant or the app proposes new days for tasks whose planned day has passed. The owner reviews the list on the website, it is saved as one step, and the whole run can be undone. No assistant can approve it. It was checked in production with three test tasks. [Current status and what was not checked](STATUS.md).
