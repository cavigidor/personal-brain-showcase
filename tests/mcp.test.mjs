import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { connect } from "../examples/client.mjs";
import { toolDefinitions } from "../src/workspace-tools.ts";

async function start(context) {
  const { callTool, close } = await connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../server/mcp.mjs", import.meta.url))],
      env: { ...process.env, DEMO_DATE: "2027-03-10" },
    }),
  );
  context.after(close);
  return callTool;
}
const change = (expected_revision) => ({
  expected_revision,
  request_id: randomUUID(),
});

test("a separate process serves the fictional workspace over MCP", async (context) => {
  const call = await start(context);
  const projects = await call("list_projects");
  assert.equal(projects.revision, 0);
  assert.equal(projects.items.length, 4);
  assert.deepEqual(
    (await call("find_overdue_tasks", { as_of: "2027-03-10" })).items.map(
      ({ id }) => id,
    ),
    ["fh-label-mismatch", "lv-acceptance-plan"],
  );
  assert.deepEqual(
    (
      await call("list_upcoming_deadlines", {
        from: "2027-03-10",
        to: "2027-03-12",
      })
    ).items.map(({ id }) => id),
    ["fh-inventory-check", "lv-field-mapping", "fh-cutover-rehearsal"],
  );
  // The weekly session starts on March 11 and repeats on March 18.
  assert.deepEqual(
    (
      await call("list_calendar_blocks", {
        from: "2027-03-15",
        to: "2027-03-19",
      })
    ).items.map(({ occurrenceDate }) => occurrenceDate),
    ["2027-03-18"],
  );
  await assert.rejects(
    call("list_calendar_blocks", { from: "2027-03-19", to: "2027-03-15" }),
    /date range/,
  );
});

test("writes check the revision, repeat safely and stay in their own process", async (context) => {
  const call = await start(context);
  const task = {
    ...change(0),
    id: "new-task",
    title: "Check the sample index",
  };
  assert.equal((await call("create_task", task)).revision, 1);
  const repeat = await call("create_task", task);
  assert.equal(repeat.duplicate, true);
  assert.equal(repeat.revision, 1);
  await assert.rejects(
    call("create_task", { ...task, title: "Different" }),
    /different change/,
  );
  await assert.rejects(call("complete_task", { ...change(0), id: task.id }), {
    status: 409,
    revision: 1,
  });
  await call("complete_task", { ...change(1), id: task.id });
  assert.equal((await call("get_task", { id: task.id })).task.done, true);
  await call("reopen_task", { ...change(2), id: task.id });
  assert.equal((await call("get_task", { id: task.id })).task.done, false);

  const other = await start(context);
  assert.deepEqual(await other("list_tasks", { query: "sample index" }), {
    revision: 0,
    items: [],
  });
});

test("deleting needs confirmation and invalid changes save nothing", async (context) => {
  const call = await start(context);
  await assert.rejects(
    call("delete_task", { ...change(0), id: "fh-scope" }),
    /confirm_delete/,
  );
  await assert.rejects(
    call("update_calendar_block", {
      ...change(0),
      id: "lv-mapping-review",
      patch: { endTime: "13:00" },
    }),
    /time range/,
  );
  // Reminders are outside the task tools.
  await assert.rejects(
    call("complete_task", { ...change(0), id: "fh-status-update" }),
    { status: 404 },
  );
  assert.equal((await call("list_projects")).revision, 0);
  await call("delete_task", {
    ...change(0),
    id: "fh-scope",
    confirm_delete: true,
  });
  await assert.rejects(call("get_task", { id: "fh-scope" }), { status: 404 });
});

test("the MCP document lists every tool", async () => {
  const { readFile } = await import("node:fs/promises");
  const document = await readFile(
    new URL("../docs/MCP.md", import.meta.url),
    "utf8",
  );
  for (const name of Object.keys(toolDefinitions))
    assert.ok(document.includes(`\`${name}\``), name);
});
