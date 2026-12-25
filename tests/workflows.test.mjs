import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { addDays, format, isWeekend, parseISO } from "date-fns";
import { createDemoData } from "../src/demo-data.ts";
import { WORKFLOWS, execute, prepare, verify } from "../src/workflows.ts";
import { callTool, createWorkspace } from "../src/workspace-tools.ts";

const run = promisify(execFile);
const example = (...args) =>
  run(process.execPath, args, {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
  });
const transcript = (name) =>
  readFile(
    new URL(`../examples/transcripts/${name}.txt`, import.meta.url),
    "utf8",
  );
const connectTo = (workspace) => async (tool, input) =>
  callTool(workspace, tool, input);

for (const { id } of WORKFLOWS)
  test(`the ${id} example matches its published transcript`, async () => {
    const { stdout } = await example("examples/workflow.mjs", id, "--approve");
    assert.equal(stdout, await transcript(id));
  });

for (const name of ["safety", "sync", "recovery"])
  test(`the ${name} example matches its published transcript`, async () => {
    const { stdout } = await example(`examples/${name}.mjs`);
    assert.equal(stdout, await transcript(name));
  });

test("without approval nothing is saved", async () => {
  const { stdout } = await example("examples/workflow.mjs", "triage");
  assert.match(stdout, /Not approved. Nothing was saved./);
  assert.doesNotMatch(stdout, /revision 1/);
});

test("workflows work on every weekday, keep deadlines and are finished after one run", async () => {
  for (let offset = 0; offset < 7; offset += 1) {
    const day = addDays(parseISO("2027-03-08"), offset);
    const clock = { today: format(day, "yyyy-MM-dd"), time: "13:10" };
    for (const workflow of WORKFLOWS) {
      const workspace = createWorkspace(createDemoData(day));
      const call = connectTo(workspace);
      const before = structuredClone(workspace.data.tasks);
      const { changes, revision } = await prepare(workflow, clock, call);
      assert.equal(workspace.revision, 0);
      assert.ok(changes.length, `${workflow.id} on ${clock.today}`);
      for (const { input } of changes)
        if (input.startTime) {
          assert.equal(isWeekend(parseISO(input.date)), false);
          assert.ok(input.date > clock.today || input.startTime >= clock.time);
        }
      await execute(changes, revision, call);
      assert.ok((await verify(changes, call)).every(({ matches }) => matches));
      if (workflow.id === "triage")
        for (const task of before)
          assert.equal(
            workspace.data.tasks.find(({ id }) => id === task.id).dueDate,
            task.dueDate,
          );
      assert.deepEqual((await prepare(workflow, clock, call)).changes, []);
    }
  }
});

test("triage reports a task that has no free time before its deadline", async () => {
  const data = createDemoData(parseISO("2027-03-10"));
  data.tasks = data.tasks.filter(({ id }) => id === "lv-field-mapping");
  data.events = ["2027-03-10", "2027-03-11"].map((date) => ({
    id: date,
    title: "Client workshop",
    date,
    startTime: "09:00",
    endTime: "17:00",
    kind: "event",
  }));
  const { changes, open } = await prepare(
    WORKFLOWS[0],
    { today: "2027-03-10", time: "08:30" },
    connectTo(createWorkspace(data)),
  );
  assert.deepEqual(changes, []);
  assert.match(open[0], /Get the order field mapping approved/);
});

test("a change made after the proposal stops the run before anything is overwritten", async () => {
  const workspace = createWorkspace(createDemoData(parseISO("2027-03-10")));
  const call = connectTo(workspace);
  const clock = { today: "2027-03-10", time: "08:30" };
  const { changes, revision } = await prepare(WORKFLOWS[0], clock, call);
  await call("complete_task", {
    id: "fh-label-mismatch",
    expected_revision: 0,
    request_id: crypto.randomUUID(),
  });
  const saved = workspace.data;
  await assert.rejects(execute(changes, revision, call), { status: 409 });
  assert.equal(workspace.data, saved);
});
