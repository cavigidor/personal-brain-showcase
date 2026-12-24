// Two MCP clients share one workspace. Shows what happens when they collide or repeat themselves.
// Usage: node examples/safety.mjs
import { randomUUID } from "node:crypto";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { parseISO } from "date-fns";
import { createServer } from "../server/create-server.mjs";
import { createDemoData } from "../src/demo-data.ts";
import { createWorkspace } from "../src/workspace-tools.ts";
import { connect } from "./client.mjs";

const workspace = createWorkspace(createDemoData(parseISO("2027-03-10")));
async function assistant(name) {
  const [client, server] = InMemoryTransport.createLinkedPair();
  await createServer(workspace).connect(server);
  return connect(client, name);
}
const a = await assistant("assistant-a");
const b = await assistant("assistant-b");
const refused = async (call) => {
  try {
    await call;
  } catch (error) {
    return `refused (${error.status}): ${error.message}`;
  }
  throw new Error("Expected the call to be refused");
};

console.log("Two assistants, one workspace\n");
const { revision } = await a.callTool("list_projects");
await b.callTool("list_projects");
console.log(`Both read revision ${revision}.\n`);

console.log("1. A completes a task. B still holds the old revision");
const complete = {
  id: "fh-label-mismatch",
  expected_revision: revision,
  request_id: randomUUID(),
};
const first = await a.callTool("complete_task", complete);
console.log(`   A complete_task -> saved as revision ${first.revision}`);
const edit = { id: "lv-acceptance-plan", patch: { priority: "high" } };
console.log(
  `   B update_task   -> ${await refused(
    b.callTool("update_task", {
      ...edit,
      expected_revision: revision,
      request_id: randomUUID(),
    }),
  )}`,
);

console.log("\n2. B reads again and sends the edit with the new revision");
const { revision: latest } = await b.callTool("get_task", { id: edit.id });
const second = await b.callTool("update_task", {
  ...edit,
  expected_revision: latest,
  request_id: randomUUID(),
});
console.log(`   B update_task   -> saved as revision ${second.revision}`);

console.log("\n3. A never saw its reply and repeats the same request");
const repeat = await a.callTool("complete_task", complete);
console.log(
  `   A complete_task -> duplicate: ${repeat.duplicate}, still revision ${repeat.revision}`,
);

console.log("\n4. Unsafe or invalid requests");
const next = () => ({
  expected_revision: workspace.revision,
  request_id: randomUUID(),
});
await refused(b.callTool("delete_task", { ...next(), id: "fh-scope" }));
console.log("   Delete without confirm_delete -> refused");
console.log(
  `   Block that ends before it starts -> ${await refused(
    b.callTool("update_calendar_block", {
      ...next(),
      id: "lv-mapping-review",
      patch: { endTime: "13:00" },
    }),
  )}`,
);
console.log(
  `   Link to a project that does not exist -> ${await refused(
    b.callTool("update_task", {
      ...next(),
      id: "fh-scope",
      patch: { projectId: "missing" },
    }),
  )}`,
);

const { task: completed } = await a.callTool("get_task", { id: complete.id });
const { task: edited } = await a.callTool("get_task", { id: edit.id });
const { items } = await a.callTool("list_tasks", {});
const intact =
  completed.done &&
  edited.priority === "high" &&
  items.some(({ id }) => id === "fh-scope") &&
  workspace.revision === 2;
console.log(
  `\nResult: revision ${workspace.revision}. ${intact ? "Both edits are saved once and nothing else changed." : "Unexpected state."}`,
);
if (!intact) process.exitCode = 1;
await Promise.all([a.close(), b.close()]);
