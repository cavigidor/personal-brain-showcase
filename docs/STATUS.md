# Status and limits

Production status on December 25, 2026. "Released" means it runs in the private application today.

## Released

| Capability                                                            | Evidence                                                                                                                                                                                                                    |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 35 MCP tools for ChatGPT and Claude                                   | 27 were in use before December 24. Version history added three, the overdue rules two, and replanning three. Restoring through an assistant is tested locally only                                                          |
| Record-level storage                                                  | Every record and link was identical after the switch. Saves and a deletion were checked afterwards, and the first scheduled backup and job automation on it passed                                                          |
| Downloading only what changed                                         | A check with nothing new is about 240 bytes in production, measured on 56 checks. Test edits from ChatGPT and the Claude connection reached the open website within about 2 and 7 seconds                                   |
| Merging edits to different records or details                         | Automated tests with several stand-in clients writing at once. In production, a save based on older data was accepted when unaffected and refused when the same task had changed                                            |
| Showing both versions when one detail was edited twice                | Automated tests only                                                                                                                                                                                                        |
| Version history and recovery                                          | In production, the owner undid one edit, recovered a deleted task and permanently deleted another on the website, all with test records. The existing records were unchanged afterwards                                     |
| Overdue means a missed deadline, and missed plans have their own list | The owner confirmed the list counts in production, with ChatGPT. A Claude connection also read the new list. No existing record changed in the release                                                                      |
| A time zone setting                                                   | The owner confirmed the preview of a change to New York in production, with ChatGPT. No change of zone has been saved in production                                                                                         |
| Clearer tool replies                                                  | Assistants can clear a date or a project link, and errors name the field and the next step. Clearing a deadline and the reply for a missing task were checked in production with a test record, the rest by automated tests |
| Replanning missed work, with the owner's approval                     | In production, with three test tasks: Claude and ChatGPT each made a proposal. One was approved and undone on the website, the other declined. A task edited after the proposal was left out. Proposing changed no task     |
| Rollback                                                              | Rehearsed for the storage, sync and version history releases. It has not been needed in production                                                                                                                          |
| Daily backups                                                         | Each backup, including the history, is restored into an empty database and compared. The first scheduled backup after the December 24 releases passed                                                                       |
| Automated checks                                                      | Type checks, unit and integration tests, backend tests and Chromium browser tests run on every pull request                                                                                                                 |

## Not checked

These were not performed, so they are not claimed as working:

| Check                                                      | Sync                                              | Version history |
| ---------------------------------------------------------- | ------------------------------------------------- | --------------- |
| A physical iPhone                                          | Not performed                                     | Not performed   |
| The Claude Chat app itself                                 | Not performed. Another Claude connection was used | Not performed   |
| One detail changed on two real devices                     | Not performed                                     | Does not apply  |
| Safari's browser engine                                    | Automated tests only                              | Not performed   |
| A restore by ChatGPT or Claude in production               | Does not apply                                    | Not performed   |
| A restore refused because of a newer change, in production | Does not apply                                    | Not performed   |

The overdue rules, time zone setting and tool replies were released on December 24, 2026, and that work was closed on December 25. Reconnecting the external calendar on this version is unverified, use of the Claude Chat app itself is not confirmed, and a physical iPhone was not tested.

The first unattended backup and job automation after the three December 24 releases ran on December 25, 2026, on the last of them. Both passed. The automation was checked in the database, not on the website.

Replanning was released on December 25, 2026. Not checked in production: an edit made in the seconds between opening the review and saving it, and the app's own suggestion. Both are covered by automated tests only. A physical iPhone and Safari's browser engine were not tested. The first unattended backup and job automation on this version have not been confirmed yet.

## In development and planned

| Capability                                        | Note                                                                                                            |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Further workflows, triggers and notifications     | In development, not released. Today a run starts with a button or an assistant, and nothing is saved unattended |
| Dependencies, staffing capacity and delivery risk | Not started                                                                                                     |
| Imports from external files and APIs              | Not started                                                                                                     |
| A measured business case study                    | Not started                                                                                                     |

## Known gaps

- Approval protects workflow runs, not every edit. An assistant can still change a task directly.
- Assistants cannot edit or delete one day of a repeating calendar block. The website can.
- Claude Chat, Claude Code and an automation share one sign-in, so the history shows all three as Claude.
- History starts on December 24, 2026. Earlier changes exist only in backups. Edits are kept for 180 days and deleted records for one year, within 100 MB.
- An unanswered edit conflict is visible only on the device where it was made.
- Text is compared as a whole, so two edits to different sentences of one note are a conflict.
- The system has one user. It has not been tested with a team.

## This repository

- The website and MCP server keep separate copies of the sample data.
- The tools refuse any change based on an older revision, as production did before December 24, 2026. The newer behavior is shown in a separate model.
- Version history and recovery are shown with a small model that runs on a copy. The demo workspace does not record earlier values.
- The workflows use fixed rules, not an AI model. They are a demonstration, not the production workflow code.
- There is no sign-in, cloud storage, notification or external calendar.
