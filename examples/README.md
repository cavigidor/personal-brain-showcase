# Assistant workflow examples

| Command                 | Shows                                                               | Output                                   |
| ----------------------- | ------------------------------------------------------------------- | ---------------------------------------- |
| `npm run demo:triage`   | Late and at-risk work gets time on the calendar. Deadlines stay put | [triage.txt](transcripts/triage.txt)     |
| `npm run demo:kickoff`  | A signed client becomes an active project with a dated plan         | [kickoff.txt](transcripts/kickoff.txt)   |
| `npm run demo:safety`   | Two assistants collide, repeat a request and send invalid changes   | [safety.txt](transcripts/safety.txt)     |
| `npm run demo:sync`     | A model of incremental sync and conflict handling                   | [sync.txt](transcripts/sync.txt)         |
| `npm run demo:recovery` | A model of undoing one change and recovering a deleted record       | [recovery.txt](transcripts/recovery.txt) |

These use scripts. [One recorded run by Claude](transcripts/claude.md) shows a real assistant on the same server.

The first two ask before saving. Add `-- --approve` to skip the question. They use a fixed date, so the output matches the transcripts. The tests check that.

Each example starts its own workspace in memory. Nothing is stored.

## Use a real assistant

The demo server works with MCP clients that can start a local program. ChatGPT connects to remote servers only, so it cannot use this local demo.

For Claude Code, run this in the repository:

```sh
claude mcp add workflow-demo -- node "$PWD/server/mcp.mjs"
```

For other clients, use `node` as the command and the full path to `server/mcp.mjs` as its argument.

Then try:

- "Which client work is late or at risk this week? Suggest time for it, and wait for my approval before you save anything."
- "Quillmoor signed today. Start the project and plan a kickoff for next week."
- "Move the Lantern Vale mapping review to 15:00 and tell me what else is on that day."
- "Delete the finished scope task." The tool needs an explicit confirmation.

A real assistant words things and plans in its own way, so its result will differ from the transcripts. The server's checks stay the same.
