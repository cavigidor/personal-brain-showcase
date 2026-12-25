// A model of version history and recovery. Production has worked this way since December 24, 2026.
// Usage: node examples/recovery.mjs
import { parseISO } from "date-fns";
import { createDemoData } from "../src/demo-data.ts";
import { RECOVERIES, runRecovery } from "../src/recoveries.ts";

const data = createDemoData(parseISO("2027-03-10"));
let expected = true;
const check = (condition) => (expected &&= condition);

console.log("Version history and recovery (a model, not the production code)");
for (const [index, recovery] of RECOVERIES.entries()) {
  const { mistake, later } = recovery;
  const { result, task, original, identical } = runRecovery(data, recovery);
  console.log(`\n${index + 1}. ${recovery.title}`);
  console.log(`   ${mistake.text}.`);
  if (later) console.log(`   ${later.text}.`);
  console.log("   You undo Claude's change.");
  if (recovery.id === "edit") {
    console.log(`   Priority: ${task.priority}, as before the mistake`);
    console.log(`   Notes:    ${task.notes}`);
    check(
      result.status === "restored" &&
        task.priority === original.priority &&
        task.notes === later.patch.notes,
    );
  } else if (recovery.id === "deletion") {
    console.log(
      `   ${identical ? "The task is back with the same ID, content and place in the list" : "The task differs"}`,
    );
    check(result.status === "restored" && identical);
  } else {
    const [newer] = result.newer;
    console.log(`   Refused: ${result.reason}`);
    console.log(`   Current title: ${newer.current}`);
    console.log(`   Earlier title: ${newer.earlier}`);
    const chosen = runRecovery(data, recovery, ["title"]);
    console.log("   You choose the earlier title.");
    console.log(`   Title: ${chosen.task.title}`);
    check(
      result.status === "refused" &&
        task.title === later.patch.title &&
        chosen.task.title === original.title,
    );
  }
}
if (!expected) {
  console.error("\nUnexpected result.");
  process.exitCode = 1;
}
