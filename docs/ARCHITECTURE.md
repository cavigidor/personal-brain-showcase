# Architecture

The first five diagrams describe the private production system. The last describes this repository. The production source code is not included. [MCP and assistants](MCP.md) covers the tool contract.

## Production today

```mermaid
flowchart TB
    subgraph Clients
        Site["Website<br/>React and TypeScript on Vercel"]
        GPT["ChatGPT"]
        Claude["Claude"]
    end
    subgraph Supabase
        Edge["Edge Function<br/>API and MCP server"]
        Auth["Sign-in and OAuth"]
        subgraph Postgres
            Records[("Projects, tasks, calendar blocks,<br/>notes and activity")]
            Receipts[("Revision and request receipts")]
            History[("Change history")]
        end
    end
    Backup["Daily backup with restore test<br/>stored outside Supabase"]
    Site -->|"HTTPS, signed-in session"| Edge
    GPT -->|"MCP, OAuth token"| Edge
    Claude -->|"MCP, OAuth token"| Edge
    Edge --> Auth
    Edge --> Records
    Edge --> Receipts
    Records -->|"Every change"| History
    Records --> Backup
    History --> Backup
```

- **One set of rules.** The website and the assistants use the same TypeScript validation and business rules.
- **Records, not a document.** Each record has its own row. The database enforces links, so a task cannot point to a missing project.
- **One owner.** The system serves one person. Every request checks that person's identity and a live session, and the database applies row-level security.

## How an assistant saves a change

```mermaid
sequenceDiagram
    actor Person
    participant AI as ChatGPT or Claude
    participant MCP as MCP server
    participant DB as Postgres
    Person->>AI: Ask in plain language
    AI->>MCP: Read tasks and calendar
    MCP-->>AI: Records and revision 41
    AI->>MCP: Change, expected revision 41, request ID
    MCP->>MCP: Check input, links and business rules
    MCP->>DB: Save if nothing it depends on changed after 41
    alt No change that matters
        DB-->>MCP: Saved as a new revision
        MCP-->>AI: New revision
    else Something it depends on changed
        DB-->>MCP: Refused
        MCP-->>AI: Conflict, read again
    end
    AI->>MCP: Read the record again
    MCP-->>AI: Saved values
```

- **Revision check.** An assistant working from old data cannot overwrite newer work. Changes to unrelated records do not get in its way.
- **Request ID.** The server keeps a receipt for each request. Sending the same request again returns the first result.
- **Deletion.** All four delete tools need an explicit confirmation value.
- **Approval.** Asking the person before a change is up to the assistant app and its settings. The server does not hold changes for approval. The approval step in this repository's demo shows a good pattern for the client side.

## The storage migration

Production used to keep the whole workspace in one JSON document in one row. It had reached 97.4% of its size limit, and every small edit rewrote the whole document. In December 2026 it moved to one row per record.

```mermaid
flowchart LR
    A["Backup and<br/>restore test"] --> B["Add empty tables"]
    B --> C["Release a backend that<br/>works with both storages"]
    C --> D["Observe"]
    D --> E["Copy, compare and switch<br/>in one transaction"]
    E --> F["Check saves from<br/>each client"]
    E -->|"Any difference"| G["Cancel, document<br/>stays active"]
    F -->|"Problem"| H["Rebuild the document<br/>from the rows"]
```

- The switch takes the same lock as every save, so an edit lands before the copy or after it, never between.
- The database rebuilds the document from the new rows and compares the two. A difference cancels the switch.
- Rolling back keeps the edits made after the switch. It was rehearsed with clients writing the whole time.

| Alternative                         | Why not                                                      |
| ----------------------------------- | ------------------------------------------------------------ |
| Raise the document limit again      | Every read and save keeps growing with the data              |
| Split the document into a few parts | Tasks are most of the data, so the same limit returns        |
| One generic table for all records   | The database could not enforce links or index dates properly |

## Sync and conflicts

Released December 24, 2026. Before that, the website downloaded the whole workspace every 8 seconds. If someone else saved while an edit was on its way, the owner had to compare both copies, even when the edits had nothing to do with each other.

```mermaid
flowchart LR
    Tab["Website"] -->|"What changed after revision 41?"| API["Backend"]
    API -->|"Nothing"| Same["About 240 bytes"]
    API -->|"Only the changed records"| Merge{"Same detail edited<br/>in two places?"}
    Merge -->|No| Both["Keep both edits"]
    Merge -->|Yes| Ask["Keep both versions<br/>and ask the owner"]
```

- **Change feed.** Each row stores the revision that last changed it, so the backend can answer with only newer rows.
- **Exactness check.** Each answer carries a fingerprint of the record list. A browser whose list does not match downloads everything again.
- **Three-way merge.** The website compares its copy and the shared copy with the last version both had. Fields that belong together, such as a start and end time, count as one detail.
- **Nothing lost.** The version that is not used is stored before anything is replaced.
- **Assistants.** A save based on older data is accepted if nothing it depends on has changed. Otherwise it is refused as before.

| Alternative                     | Why not                                                                                 |
| ------------------------------- | --------------------------------------------------------------------------------------- |
| Live push from the database     | Needs a permanent connection, and still needs this change feed after every interruption |
| Last edit wins                  | Simple, and it silently loses edits                                                     |
| A shared-editing (CRDT) library | Would replace the stored format and the backups built on it                             |

`npm run demo:sync` runs [a small model](../src/sync-model.ts) of the change feed, merge and conflicts. The rest of this demo keeps the earlier check, one revision for the whole workspace.

Edits from the website, ChatGPT and a Claude connection were checked in production. One detail changed on two real devices was not, and neither was a physical iPhone. [All unperformed checks](STATUS.md#not-checked).

## Version history and recovery

Released December 24, 2026. Before that, a mistake could be recovered only from a daily backup.

```mermaid
flowchart LR
    Save["Any save, from<br/>any client"] --> Tx["One transaction:<br/>record and history"]
    Tx --> List["Owner picks one<br/>earlier change"]
    List --> Check{"Changed again<br/>since then?"}
    Check -->|No| Restore["Restore as a<br/>normal new save"]
    Check -->|Yes| Compare["Show both values,<br/>keep the newer one<br/>unless the owner chooses"]
```

- **Recorded by the database.** A change and its history are stored together or not at all, whichever client made it.
- **One change at a time.** Undoing an edit puts back only the fields it touched. A deleted record returns with the same ID, content, place and links.
- **A restore is an ordinary save.** It passes the same checks, appears in the history and can be undone.
- **Start.** History begins at its activation on December 24, 2026. Earlier changes exist only in backups.
- **Limits.** Edits are kept for 180 days and deleted records for one year, within a total limit of 100 MB. If it is reached, the oldest edits go first.
- **Permanent deletion.** Only the owner can do it, only on the website, and the page first says where copies can remain.

The owner checked undoing, recovery and permanent deletion on the website in production. A restore by an assistant is tested locally only.

`npm run demo:recovery` runs [a small model](../src/history-model.ts) of undoing one change, bringing back a deleted record and refusing to replace newer work. It keeps its history in memory and has no time limits, permanent deletion or database. The demo workspace itself does not record history.

## This repository

```mermaid
flowchart LR
    subgraph Browser
        UI["React website"] --> Core1["Shared rules"]
        Demo["AI workflow screen"] --> Tools1["Workspace tools"] --> Core1
        Core1 --> Local[("Browser storage")]
    end
    subgraph "Node.js process"
        Client["Example script or<br/>local AI assistant"] -->|"MCP over stdio"| Server["MCP server"]
        Server --> Tools2["Workspace tools"] --> Core2["Shared rules"]
        Core2 --> Memory[("Memory")]
    end
```

Both halves run the same files: [`src/workspace-tools.ts`](../src/workspace-tools.ts) and [`src/actions.ts`](../src/actions.ts). They start from the same sample data and keep separate copies, so an assistant's change does not appear on the website. MCP changes are gone when the process ends.

### Where the demo behaves differently

| Topic                       | Production                                               | Demo                                                                          |
| --------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Missed plans                | Listed separately from overdue tasks                     | Not listed                                                                    |
| Replanning missed work      | A stored proposal that the owner approves on the website | Not included. The scripted workflows ask for approval in the page or terminal |
| Time zone                   | A setting, with a review before a change                 | The time zone of the browser                                                  |
| Repeating calendar blocks   | The MCP list returns the series and the days it occurs   | The list returns each occurrence                                              |
| Long lists                  | Returned in pages                                        | Returned whole                                                                |
| History                     | Every change with its earlier values, and recovery       | The last 100 changes, without earlier values. Undo in the browser             |
| Changes based on older data | Accepted if nothing they depend on has changed           | Refused after any newer save                                                  |
