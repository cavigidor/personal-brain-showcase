// A model of incremental sync and conflict handling. Production has worked this way since December 24, 2026.
// Usage: node examples/sync.mjs
import { parseISO } from "date-fns";
import { COLLISIONS, runBefore, runReleased } from "../src/collisions.ts";
import { createDemoData } from "../src/demo-data.ts";
import { RecordStore, SyncClient } from "../src/sync-model.ts";

const size = (bytes) =>
  bytes < 1000 ? `${bytes} bytes` : `${(bytes / 1000).toFixed(1)} KB`;
const received = (client, action) => {
  const before = client.received;
  action();
  return client.received - before;
};

console.log(
  "Incremental sync and conflict handling (a model, not the production code)\n",
);
const [sample] = createDemoData(parseISO("2027-03-10")).tasks;
const store = new RecordStore(
  Array.from({ length: 1000 }, (_, index) => ({
    ...sample,
    id: `task-${String(index).padStart(4, "0")}`,
  })),
);
const website = new SyncClient(store);
const assistant = new SyncClient(store);
console.log("1. What one website tab downloads, with 1,000 invented tasks");
console.log(`   Whole workspace   ${size(website.received)}`);
console.log(
  `   Nothing new       ${size(received(website, () => website.sync()))}`,
);
assistant.edit("task-0007", { priority: "normal" });
assistant.sync();
console.log(
  `   One edited task   ${size(received(website, () => website.sync()))}`,
);

console.log("\n2. A website tab and an assistant edit at the same moment");
const data = createDemoData(parseISO("2027-03-10"));
let expected = true;
for (const collision of COLLISIONS) {
  const { refused } = runBefore(data, collision);
  const { assistantSaved, websiteSaved, conflicts } = runReleased(
    data,
    collision,
  );
  const conflict = conflicts[0];
  console.log(`   ${collision.title}`);
  console.log(
    `      Before:   ${refused ? "the second edit is refused, and a person compares both copies" : "both saved"}`,
  );
  console.log(
    `      Released: ${
      conflict
        ? `"${conflict.shared}" stays in use, "${conflict.mine}" is kept until someone chooses`
        : "both edits are saved"
    }`,
  );
  expected &&=
    refused &&
    assistantSaved &&
    (collision.id === "same"
      ? conflicts.length === 1 && !websiteSaved
      : conflicts.length === 0 && websiteSaved);
}
if (!expected) {
  console.error("\nUnexpected result.");
  process.exitCode = 1;
}
