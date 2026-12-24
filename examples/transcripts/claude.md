# A recorded run with a real assistant

On December 23, 2026, Claude (Opus 5.6) worked through this request on the demo server, choosing its own tool calls. The request was written for this test and allowed saving, so there was no separate approval step. The model had seen the sample data beforehand. The workspace is fictional. This is one run, not a measure of how reliable an assistant is.

> We need the cutover rehearsal done before Friday's steering call. Book what has to happen first, two hours each, keep the deadlines, and tell me what worries you. Go ahead and save.

## What it did

| Call                                                                                                                                                                                                                                                                                              | Reply                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `list_projects` `{}`                                                                                                                                                                                                                                                                              | 4 found, revision 0                |
| `list_tasks` `{"project_id": "fable-harbor", "done": false}`                                                                                                                                                                                                                                      | 5 found, revision 0                |
| `list_calendar_blocks` `{"from": "2027-03-10", "to": "2027-03-12"}`                                                                                                                                                                                                                               | 4 found, revision 0                |
| `create_calendar_block` `{"id": "fh-label-fix-session", "title": "Label fix", "date": "2027-03-10", "startTime": "11:30", "endTime": "13:30", "kind": "work-session", "taskId": "fh-label-mismatch", "projectId": "fable-harbor", "category": "Project Work", "expected_revision": 0}`            | Saved as revision 1                |
| `create_calendar_block` `{"id": "fh-rehearsal-session", "title": "Cutover rehearsal", "date": "2027-03-11", "startTime": "13:00", "endTime": "15:00", "kind": "work-session", "taskId": "fh-cutover-rehearsal", "projectId": "fable-harbor", "category": "Project Work", "expected_revision": 1}` | Saved as revision 2                |
| `update_task` `{"id": "fh-label-mismatch", "patch": {"plannedDate": "2027-03-10"}, "expected_revision": 2}`                                                                                                                                                                                       | Saved as revision 3                |
| `update_task` `{"id": "fh-cutover-rehearsal", "patch": {"plannedDate": "2027-03-11"}, "expected_revision": 3}`                                                                                                                                                                                    | Saved as revision 4                |
| `get_task` `{"id": "fh-label-mismatch"}`                                                                                                                                                                                                                                                          | Planned 2027-03-10, due 2027-03-08 |
| `get_task` `{"id": "fh-cutover-rehearsal"}`                                                                                                                                                                                                                                                       | Planned 2027-03-11, due 2027-03-12 |
| `list_calendar_blocks` `{"from": "2027-03-10", "to": "2027-03-12"}`                                                                                                                                                                                                                               | 6 found, revision 4                |

Request IDs are left out.

## What it planned, and why

| Time            | Work                                 | Reason                                                |
| --------------- | ------------------------------------ | ----------------------------------------------------- |
| Wed 10:00-11:30 | Inventory validation, already booked | The rehearsal's notes say it depends on this          |
| Wed 11:30-13:30 | Label fix                            | The notes name this as the other dependency           |
| Thu 13:00-15:00 | Cutover rehearsal                    | After both, with Friday morning free for a second try |

Both deadlines stayed as they were.

## What it raised

- The label fix was due Monday. If two hours are not enough, the rehearsal moves too.
- If the inventory counts do not match on Wednesday, the rehearsal cannot start.
- The go-live decision is due next Tuesday and has no time booked. The request did not cover it, so it was left alone.

The scripted workflow gives the rehearsal an hour on Thursday because of its deadline. It cannot use the dependency, which is only written in the notes.
