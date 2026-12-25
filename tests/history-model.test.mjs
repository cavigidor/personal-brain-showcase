import assert from "node:assert/strict";
import test from "node:test";
import { HistoryStore } from "../src/history-model.ts";

const task = { id: "t", title: "Plan", notes: "Draft", done: false };
const setUp = () =>
  new HistoryStore([{ ...task, id: "s" }, task, { ...task, id: "u" }]);

test("undoing one edit keeps later edits to other fields", () => {
  const store = setUp();
  const wrong = store.edit("Claude", "t", { title: "Wrong" });
  store.edit("Website", "t", { notes: "Reviewed" });
  store.edit("Website", "u", { title: "Other" });
  const result = store.undo("Website", wrong.id, "r1");
  assert.equal(result.status, "restored");
  assert.equal(result.entry.undid, wrong.id);
  assert.deepEqual(store.get("t"), { ...task, notes: "Reviewed" });
  assert.equal(store.get("u").title, "Other");
});

test("a deleted record returns with its ID, content and place", () => {
  const store = setUp();
  const before = store.records();
  const gone = store.remove("Claude", "t");
  assert.equal(store.get("t"), undefined);
  assert.equal(store.undo("Website", gone.id, "r1").status, "restored");
  assert.deepEqual(store.records(), before);
  assert.equal(store.undo("Website", gone.id, "r2").status, "refused");
});

test("a newer value is never replaced without a choice", () => {
  const store = setUp();
  const first = store.edit("Claude", "t", { title: "A", notes: "B" });
  store.edit("Website", "t", { title: "C" });
  const before = store.records();
  const refused = store.undo("Claude", first.id, "r1");
  assert.equal(refused.status, "refused");
  assert.deepEqual(refused.newer, [
    { field: "title", earlier: "Plan", current: "C" },
  ]);
  assert.deepEqual(store.records(), before);
  assert.equal(store.entries.length, 2);
  assert.equal(
    store.undo("Website", first.id, "r2", ["title"]).status,
    "restored",
  );
  assert.deepEqual(store.get("t"), task);
});

test("a repeated request undoes a change once, and an undo can be undone", () => {
  const store = setUp();
  const edit = store.edit("Claude", "t", { title: "A" });
  const undone = store.undo("Website", edit.id, "same");
  assert.deepEqual(store.undo("Website", edit.id, "same"), undone);
  assert.equal(store.entries.length, 2);
  assert.equal(
    store.undo("Website", edit.id, "other").status,
    "nothing to undo",
  );
  store.undo("Website", undone.entry.id, "again");
  assert.equal(store.get("t").title, "A");
});

test("fields that belong together are undone together", () => {
  const store = setUp();
  const completed = store.edit("Claude", "t", {
    done: true,
    completedAt: "2027-03-10T09:00:00Z",
  });
  store.edit("Website", "t", { completedAt: "2027-03-10T10:00:00Z" });
  assert.equal(store.undo("Claude", completed.id, "r1").status, "refused");
  assert.equal(store.get("t").done, true);
});

test("random changes can be undone back to the start", () => {
  let seed = 7;
  const random = (max) => {
    seed = (seed * 48271) % 2147483647;
    return seed % max;
  };
  for (let round = 0; round < 50; round += 1) {
    const store = setUp();
    const before = store.records();
    for (let step = 0; step < 30; step += 1) {
      const rows = store.records();
      const id = rows[random(rows.length)]?.id;
      if (!id) break;
      if (random(6) === 0) store.remove("Claude", id);
      else
        store.edit("Claude", id, {
          [["title", "notes"][random(2)]]: `v${random(5)}`,
        });
    }
    for (const entry of [...store.entries].reverse()) {
      const { status } = store.undo("Website", entry.id, `r${entry.id}`);
      assert.notEqual(status, "refused");
    }
    assert.deepEqual(store.records(), before);
  }
});
