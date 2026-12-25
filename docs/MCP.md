# MCP and assistants

ChatGPT, Claude and the website work on the same live workspace. The Model Context Protocol (MCP) gives each assistant the same tools, so none of them needs its own integration.

```mermaid
flowchart LR
    GPT["ChatGPT"] -->|"MCP over HTTPS"| Door
    Claude["Claude"] -->|"MCP over HTTPS"| Door
    Site["Website"] -->|"API"| Door
    Door["Identity and<br/>live session"] --> Input["Typed input"]
    Input --> Receipt{"Request<br/>seen before?"}
    Receipt -->|Yes| Earlier["Return the<br/>first result"]
    Receipt -->|No| Revision{"Has anything it<br/>depends on changed?"}
    Revision -->|Yes| Refuse["Refuse:<br/>read again"]
    Revision -->|No| Rules["Business rules<br/>and links"]
    Rules --> Save[("Save all<br/>or nothing")]
```

## The contract

| Rule                                          | Why it matters with several assistants                           |
| --------------------------------------------- | ---------------------------------------------------------------- |
| Every read returns the workspace revision     | An assistant knows which version its plan is based on            |
| Every change names the revision it expects    | An assistant with older data cannot overwrite another one's work |
| Every change carries a request ID             | A repeated request is applied once                               |
| Inputs are strict                             | A misspelled field is refused, not ignored                       |
| Deleting needs an explicit confirmation value | Extra protection when a request is misread                       |
| Read and delete tools are labeled as such     | The assistant app can decide when to ask the person              |

Since December 24, 2026, production accepts a change based on an older revision if nothing it depends on has changed since. The tools in this demo still refuse it after any newer save.

The server does not ask for approval itself. That belongs to the assistant app and its settings. The workflows in this demo show the approval step a client can add.

## Tools

Production has 35. This repository includes the 14 below, with the same names and main input fields. Production accepts a few more optional ones, such as an empty value that clears a date.

| Purpose                      | Tools                                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Read                         | `list_projects`, `list_tasks`, `get_task`, `find_overdue_tasks`, `list_upcoming_deadlines`, `list_calendar_blocks` |
| Change tasks                 | `create_task`, `update_task`, `complete_task`, `reopen_task`, `delete_task`                                        |
| Change projects and calendar | `update_project`, `create_calendar_block`, `update_calendar_block`                                                 |

The other 21 create and delete projects, delete calendar blocks, read the full dashboard, record activity, read two special task lists, propose and read workflow runs, and list and restore earlier versions.

### Rules for restoring

- `restore_record` undoes one recorded change. Its instructions limit it to an explicit request from the owner.
- It is refused as a whole when newer changes conflict. The owner then compares and chooses on the website.
- No assistant tool deletes anything permanently. That is possible only on the website.

The server cannot check whether the owner really asked. The history shows afterwards what was done and by which client.

### Workflow runs

Since December 25, 2026, an assistant in production can propose new days for tasks whose planned day has passed. The proposal changes nothing until the owner approves it on the website. No assistant tool can approve, decline or undo a run, and the database refuses it too.

This protects workflow runs only. An assistant can still edit a task directly with `update_task`.

## A change, step by step

Read first. The reply includes the revision:

```json
{
  "revision": 0,
  "items": [{ "id": "lv-acceptance-plan", "priority": "normal" }]
}
```

Then call `update_task` with that revision and a new request ID:

```json
{
  "id": "lv-acceptance-plan",
  "patch": { "priority": "high" },
  "expected_revision": 0,
  "request_id": "0b7f5f0e-3c2a-4d1b-9a55-6f1f4f0f8a10"
}
```

If another assistant saved first, this demo changes nothing. The reply says so, and `retry` explains what to do next:

```json
{
  "error": "The workspace changed: revision 1, not 0",
  "status": 409,
  "revision": 1
}
```

`npm run demo:safety` runs this with two clients. [See the output](../examples/transcripts/safety.txt).

## What was checked with real assistants

- **Production, live:** saves from the website, ChatGPT and Claude were each confirmed on the new storage on December 23, 2026, and again after the sync release on December 24. The Claude saves used a Claude connection, not the Claude Chat app.
- **Replanning, live:** Claude and ChatGPT each made one proposal in production on December 25, 2026, with test tasks. On the website, one was approved and undone, and the other declined.
- **Restoring:** not yet done by ChatGPT or Claude in production. It is tested locally only.
- **This demo, recorded:** Claude worked through [one request](../examples/transcripts/claude.md) with its own choice of tool calls.
- **This demo, scripted:** the interactive demo and the other published workflows use a script, not a model. ChatGPT was not tried with this demo.

## Limits

- Claude Chat, Claude Code and an automation share one sign-in, so the history shows all three as Claude.
- Assistants cannot edit or delete one day of a repeating calendar block. The website can.
- The other production gaps are in [Status and limits](STATUS.md#known-gaps).
