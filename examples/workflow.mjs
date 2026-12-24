// Runs one scripted assistant workflow against the real MCP server in a separate process.
// Usage: node examples/workflow.mjs <triage|kickoff> [--approve]
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { WORKFLOWS, execute, prepare, verify } from "../src/workflows.ts";
import { connect } from "./client.mjs";

const [name, flag] = process.argv.slice(2);
const workflow = WORKFLOWS.find(({ id }) => id === name);
if (!workflow || (flag && flag !== "--approve")) {
  console.error(
    `Usage: node examples/workflow.mjs <${WORKFLOWS.map(({ id }) => id).join("|")}> [--approve]`,
  );
  process.exit(1);
}

// A fixed Wednesday morning, so the output is the same on every run.
const clock = { today: "2027-03-10", time: "08:30" };
const { callTool, close } = await connect(
  new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL("../server/mcp.mjs", import.meta.url))],
    env: { ...process.env, DEMO_DATE: clock.today },
  }),
);

try {
  console.log(`${workflow.title} (scripted, no AI model is called)\n`);
  console.log(`Request: ${workflow.request}\n`);

  const { reads, revision, changes, open } = await prepare(
    workflow,
    clock,
    callTool,
  );
  console.log(`1. Read the workspace at revision ${revision}`);
  for (const { tool, input, result } of reads)
    console.log(
      `   ${tool} ${JSON.stringify(input)} -> ${result.items.length} found`,
    );

  console.log("\n2. Proposed changes. Nothing is saved yet");
  changes.forEach(({ summary, reason }, index) =>
    console.log(`   ${index + 1}. ${summary}\n      Why: ${reason}`),
  );
  open.forEach((item) => console.log(`   Still open: ${item}`));

  let approved = flag === "--approve";
  if (!approved && process.stdin.isTTY) {
    const prompt = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    approved = /^y(es)?$/i.test(
      (await prompt.question("\nSave these changes? [y/N] ")).trim(),
    );
    prompt.close();
  }
  if (!approved) {
    console.log("\nNot approved. Nothing was saved.");
  } else {
    console.log("\n3. Approved. Save one change at a time");
    await execute(changes, revision, callTool, ({ tool, input }, result) =>
      console.log(`   revision ${result.revision}: ${tool} ${input.id}`),
    );

    const checks = await verify(changes, callTool);
    const matching = checks.filter(({ matches }) => matches).length;
    console.log(
      `\n4. Read every changed record again: ${matching} of ${checks.length} match what was approved`,
    );
    if (matching !== checks.length) process.exitCode = 1;
  }
} finally {
  await close();
}
