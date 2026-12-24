# Testing and safe releases

## The path to production

```mermaid
flowchart LR
    Plan["Plan with<br/>acceptance criteria"] --> Branch["Review branch"]
    Branch --> Checks["Automated checks"]
    Checks --> Rehearse["Rehearse on a<br/>private copy"]
    Rehearse --> Review["Pull request<br/>and approval"]
    Review --> Backup["Verified backup"]
    Backup --> Release["Release in a<br/>fixed order"]
    Release --> Verify["Check live,<br/>or roll back"]
```

Database changes are added before the backend that needs them, and the backend before the website. Each step works with the version before it, so a release can stop halfway.

A check that was skipped is recorded as not performed, never as passed. [The current list](STATUS.md#not-checked) is public.

## What is tested in production's repository

| Check                      | What it covers                                                        |
| -------------------------- | --------------------------------------------------------------------- |
| Type checks and build      | The website                                                           |
| Unit and integration tests | Business rules, tools, storage and sync, with a real Postgres         |
| Backend tests              | The Edge Function in its own runtime                                  |
| Browser tests              | The website in Chromium                                               |
| Migration rehearsal        | Every record compared before and after, run by hand on a private copy |
| Restore test               | Every daily backup, restored into an empty database                   |

The first four run on every pull request. Deploying the backend is still a manual step, and there is no linter yet.

## What is tested here

| Check                       | What it covers                                                                                  |
| --------------------------- | ----------------------------------------------------------------------------------------------- |
| Type checks, lint and build | All code                                                                                        |
| MCP tests                   | The server in a separate process, through a real MCP client                                     |
| Transcript tests            | Each demonstration still prints exactly what is published                                       |
| Every weekday               | Both workflows, starting on each day of the week                                                |
| Random edits                | Four clients edit, lose replies and sync. All copies end equal, and no edit disappears silently |
| Browser tests               | The built site in desktop Chromium and iPhone-sized WebKit                                      |

All of these run in [GitHub Actions](../.github/workflows/verify.yml) on every pull request.
