# AI Workflow Platform

**[Open the interactive demo](https://cavigidor.github.io/personal-brain-showcase/)**. It runs in your browser with fictional data. No account, API key or installation is needed, and it has no connection to the production system.

AI Workflow Platform is an operational workspace that people and AI assistants share. Projects, tasks, deadlines and calendar time live in one place. ChatGPT and Claude can read it and change it through controlled tools, and every change is validated before it is saved.

The production application is private and in daily use by its owner. This repository is a standalone edition with a fictional consulting team, so you can try it, read the code and test the ideas.

![The AI workflow screen, showing three tool calls, eight proposed changes and an Approve button](docs/screenshots/desktop-workflow-proposal.png)

## Results in production

| Result                                                                                                                                                                    | Measured on                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **956 records migrated** from one large JSON document to a row per record, in one transaction of about half a second. All were identical afterwards, with no broken links | Every record compared, December 23, 2026                                                |
| **About 90% lower median database save time**, from 921 ms to 88 ms                                                                                                       | Everyday edits: 27 saves before, 22 after. Database request only, not a controlled test |
| **A sync check with nothing new downloads about 0.24 KB instead of 784 KB**                                                                                               | 56 checks after the sync release and 22 full downloads before it, December 24, 2026     |
| **A check that brings changes downloads 7.4 to 8.0 KB**                                                                                                                   | 8 checks, same day                                                                      |

One number got worse: loading the whole workspace went from about 376 ms to 515 ms at the median (514 loads before, 13 after). Since the sync release, an open website rarely needs a full load. [How this was measured](docs/PERFORMANCE.md), with production and local tests kept apart.

## What is scripted, recorded and live

|                                                                                     | AI model involved?                                | Where it runs                                 | Data                    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------- | --------------------------------------------- | ----------------------- |
| **Interactive demo** ([open](https://cavigidor.github.io/personal-brain-showcase/)) | No. A fixed script takes the place of the AI      | Your browser                                  | Fictional               |
| **Recorded AI run** ([read](examples/transcripts/claude.md))                        | Yes. Claude chose its own tool calls, once        | This repository's MCP server, on one computer | Fictional               |
| **Production** ([status](docs/STATUS.md))                                           | Yes. ChatGPT and Claude, connected by their owner | The private hosted application                | Private, not shown here |

## Try it

[Open the demo](https://cavigidor.github.io/personal-brain-showcase/) and choose **AI workflow**. Run a workflow, approve it, then look at **Today** and **Calendar** to see the result. **Undo** reverses it. Your changes stay in your browser.

The workspace belongs to Thistledown Delivery Partners, an invented consultancy with three invented clients: a warehouse rollout about to go live, an order integration under way and a new client about to start.

To run it on your computer, including the MCP server, you need Node.js 22.18 or later:

```sh
git clone https://github.com/cavigidor/personal-brain-showcase.git
cd personal-brain-showcase
npm ci
npm run dev
```

## What it demonstrates

| Theme                 | In short                                                                                      | See it                                                      |
| --------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Operational workflows | A request becomes a plan, an approval, saved changes and a check                              | [Below](#an-operational-workflow-end-to-end)                |
| Several AI assistants | ChatGPT, Claude and the website share one workspace and one set of rules                      | [MCP and assistants](docs/MCP.md)                           |
| MCP architecture      | 35 tools in production, with typed inputs, revision checks and safe retries                   | [MCP and assistants](docs/MCP.md)                           |
| Scalable storage      | One row per record, moved from one large document with a rehearsed rollback                   | [The migration](docs/ARCHITECTURE.md#the-storage-migration) |
| Incremental sync      | Only changes are downloaded, instead of the whole workspace every 8 seconds                   | `npm run demo:sync`                                         |
| Conflict handling     | Separate edits combine, and a real overlap keeps both versions                                | [Below](#two-edits-at-once)                                 |
| Recovery              | Changes since December 24, 2026 are recorded with their earlier values, and one can be undone | [Below](#undo-one-change)                                   |

## An operational workflow, end to end

> What is late or due in the next three days without time set aside for it? Reserve an hour for each, but don't move any deadlines.

| Step    | What happens                                                                                   |
| ------- | ---------------------------------------------------------------------------------------------- |
| Read    | The assistant calls `find_overdue_tasks`, `list_upcoming_deadlines` and `list_calendar_blocks` |
| Propose | It lists each change with a reason. Nothing is saved yet                                       |
| Approve | A person accepts or declines                                                                   |
| Save    | Each change is sent with the revision it was based on and its own request ID                   |
| Check   | Every changed record is read again and compared with what was approved                         |

![Eight saved changes with their revisions, and eight checks that match](docs/screenshots/desktop-workflow-result.png)

The reserved time is then on the calendar, around the existing meetings:

![A week in the calendar with four new work sessions](docs/screenshots/desktop-calendar.png)

The same workflow runs from the command line against a real MCP server in a separate process. A fixed script takes the place of the AI model, so the result is the same every time and can be tested. There is also [a recorded run by Claude](examples/transcripts/claude.md), and you can [connect your own assistant](examples/README.md#use-a-real-assistant).

```sh
npm run demo:triage    # late and at-risk work
npm run demo:kickoff   # start a new client project
npm run demo:safety    # two assistants, one workspace
npm run demo:sync      # incremental sync and conflicts
npm run demo:recovery  # undo one change, recover a deletion
```

## Two edits at once

You and an assistant change something at the same moment. The assistant saves first.

| You both edit                 | Before                                            | Released December 24, 2026                                         |
| ----------------------------- | ------------------------------------------------- | ------------------------------------------------------------------ |
| Different tasks               | Your edit is refused, and you compare both copies | Both edits are saved                                               |
| Different details of one task | The same                                          | Both edits are saved                                               |
| The same detail               | The same                                          | The saved version stays in use, and yours is kept until you choose |

![The two behaviors side by side when both edits rename one task](docs/screenshots/desktop-two-edits.png)

Both protect the data: an older copy never silently replaces newer work. The released version asks a person only when there is something to decide. This repository contains [a small model of it](src/sync-model.ts), written for the showcase and tested with random edits from four clients. In production, the last case has passed automated tests but has not been tried on two real devices.

## Undo one change

An assistant makes a change you did not want. You undo that change, and other work stays.

| What happened                                 | Undoing it                                                     |
| --------------------------------------------- | -------------------------------------------------------------- |
| A wrong edit, then your own edit to the notes | The edit is undone, and your notes stay                        |
| A deleted task                                | It returns with the same ID, content and place                 |
| A wrong title, then a newer title             | Nothing changes until you have seen both titles and choose one |

![A task's history beside the result after one wrong edit is undone](docs/screenshots/desktop-undo-one-change.png)

In the demo, choose **AI workflow**, then **Undo one change**. It runs on a copy with [a small model](src/history-model.ts), written for the showcase. In production, history covers changes since December 24, 2026 and has time limits. [How production does it](docs/ARCHITECTURE.md#version-history-and-recovery).

## Architecture

```mermaid
flowchart LR
    Site["React website"] --> API["Backend on Supabase Edge Functions"]
    GPT["ChatGPT"] -->|MCP| API
    Claude["Claude"] -->|MCP| API
    API --> Rules["Shared TypeScript rules"]
    Rules --> DB[("Postgres, one row per record")]
```

This is the production system. The demo keeps its ideas and replaces the hosted parts:

|                                       | Production                                     | This repository                                                                      |
| ------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| Data                                  | Private                                        | Fictional                                                                            |
| Storage                               | Supabase Postgres                              | Browser storage, or memory in the MCP server                                         |
| Assistants                            | ChatGPT and Claude over HTTPS with OAuth       | Local MCP clients over stdio                                                         |
| MCP tools                             | 35                                             | 14 of the same tools                                                                 |
| Older edits                           | Accepted if nothing they depend on has changed | Refused after any newer save                                                         |
| Version history and recovery          | Yes                                            | A small model, on a copy. The workspace itself has undo and a list of recent changes |
| Shared between website and assistants | Yes                                            | No. Each keeps its own copy                                                          |

[Architecture and diagrams](docs/ARCHITECTURE.md) covers the save path, the storage migration, sync, version history and every difference.

## What is released and what is not

As of December 25, 2026:

| Capability in production                                          | Status                     |
| ----------------------------------------------------------------- | -------------------------- |
| Shared workspace for the website, ChatGPT and Claude              | Released                   |
| Validation, revision checks, safe retries and confirmed deletion  | Released                   |
| Record-level storage with a rehearsed migration and rollback      | Released December 23, 2026 |
| Daily backups with a restore test                                 | Released December 23, 2026 |
| Incremental sync and automatic merging of separate edits          | Released December 24, 2026 |
| Version history and recovery of single records                    | Released December 24, 2026 |
| Clearer overdue rules and a time zone setting                     | Released December 24, 2026 |
| Replanning missed work: proposal, owner approval, result and undo | Released December 25, 2026 |
| Further workflows, triggers and notifications                     | In development             |
| Capacity planning and external data imports                       | Planned                    |

[Status and limits](docs/STATUS.md) lists the evidence, the checks that were not performed and the known gaps.

Version history starts at its activation on December 24, 2026. Earlier changes exist only in backups. Edits are kept for 180 days and deleted records for one year, within a total limit of 100 MB.

## Read more

- [Case study](docs/CASE_STUDY.md): the storage problem, the decisions and what they cost
- [Testing and safe releases](docs/DELIVERY.md)
- [MCP and assistants](docs/MCP.md)
- [Architecture](docs/ARCHITECTURE.md)

## Tests

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium webkit
npm run test:browser
```

`npm test` runs the MCP server as a real process, compares every demonstration with its published transcript, and tries both workflows on every day of the week. The browser tests run the built site on desktop Chromium and iPhone-sized WebKit. GitHub Actions runs all of it on every pull request, and publishes the demo from `main` after it passes.

## Where to look in the code

| File                                               | Purpose                                                          |
| -------------------------------------------------- | ---------------------------------------------------------------- |
| [`src/workspace-tools.ts`](src/workspace-tools.ts) | The 14 tools, input validation, revision checks and safe retries |
| [`src/actions.ts`](src/actions.ts)                 | The rules every change goes through, all or nothing              |
| [`src/workflows.ts`](src/workflows.ts)             | Read, propose, save and check                                    |
| [`src/sync-model.ts`](src/sync-model.ts)           | A model of the sync: change feed, merging and conflicts          |
| [`server/`](server)                                | The MCP server                                                   |
| [`examples/`](examples)                            | Runnable demonstrations and their output                         |

Built with React, TypeScript, Vite, date-fns, Zod and the Model Context Protocol SDK. The package and MCP server keep the earlier name `personal-brain-showcase`, so existing connections still work.
