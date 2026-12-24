import assert from "node:assert/strict";
import test from "node:test";
import { RecordStore, SyncClient, mergeRecord } from "../src/sync-model.ts";

const task = {
  id: "t",
  title: "Test plan",
  notes: "Draft",
  priority: "normal",
};
const pair = (records = [task]) => {
  const store = new RecordStore(records);
  return { store, a: new SyncClient(store), b: new SyncClient(store) };
};

test("a check with nothing new stays small however large the workspace is", () => {
  const records = Array.from({ length: 1000 }, (_, index) => ({
    ...task,
    id: `t${index}`,
  }));
  const { a, b } = pair(records);
  const before = b.received;
  b.sync();
  assert.ok(b.received - before < 100);
  a.edit("t7", { title: "Changed" });
  a.sync();
  b.sync();
  assert.equal(b.get("t7").title, "Changed");
  assert.ok(b.received - before < 400);
});

test("edits to different records and different details are both kept", () => {
  const { store, a, b } = pair([task, { ...task, id: "u" }]);
  a.edit("t", { title: "Plan A" });
  b.edit("t", { notes: "Reviewed" });
  b.edit("u", { priority: "high" });
  a.sync();
  b.sync();
  a.sync();
  for (const client of [a, b]) {
    assert.deepEqual(client.get("t"), {
      ...task,
      title: "Plan A",
      notes: "Reviewed",
    });
    assert.equal(client.get("u").priority, "high");
    assert.deepEqual(client.conflicts, []);
  }
  assert.equal(store.revision, 2);
});

test("the same detail edited twice keeps the shared version and saves the other", () => {
  const { a, b } = pair();
  a.edit("t", { title: "Plan A" });
  b.edit("t", { title: "Plan B", priority: "high" });
  a.sync();
  b.sync();
  assert.equal(b.get("t").title, "Plan A");
  assert.equal(b.get("t").priority, "high");
  assert.deepEqual(b.conflicts, [
    { id: "t", detail: "title", mine: "Plan B", shared: "Plan A" },
  ]);
});

test("a start and an end time are one detail", () => {
  const base = { id: "e", date: "d", startTime: "09:00", endTime: "10:00" };
  const { record, conflicts } = mergeRecord(
    base,
    { ...base, startTime: "09:30" },
    { ...base, startTime: "08:00", endTime: "09:00" },
  );
  assert.equal(record.startTime, "08:00");
  assert.equal(conflicts.length, 1);
});

test("deleting and editing one record at once is a conflict, either way round", () => {
  for (const deleteFirst of [true, false]) {
    const { a, b } = pair();
    const [first, second] = deleteFirst ? [a, b] : [b, a];
    a.remove("t");
    b.edit("t", { title: "Still needed" });
    first.sync();
    second.sync();
    assert.equal(second.conflicts.length, 1);
    assert.equal(second.conflicts[0].detail, "record");
  }
});

test("a lost reply does not apply an edit twice or hide a newer one", () => {
  const { store, a, b } = pair();
  a.edit("t", { title: "Plan A" });
  a.sync({ loseReply: true });
  assert.equal(store.revision, 1);
  b.sync();
  b.edit("t", { notes: "Reviewed" });
  b.sync();
  a.edit("t", { priority: "high" });
  a.sync();
  assert.deepEqual(a.conflicts, []);
  assert.equal(store.revision, 3);
  assert.deepEqual(store.all().changed, [
    { ...task, title: "Plan A", notes: "Reviewed", priority: "high" },
  ]);
});

test("random edits from four clients end equal, and no edit disappears silently", () => {
  let seed = 7;
  const random = (limit) => {
    seed = (seed * 48271) % 2147483647;
    return seed % limit;
  };
  for (let round = 0; round < 40; round += 1) {
    const store = new RecordStore(
      [0, 1, 2].map((id) => ({ ...task, id: `t${id}` })),
    );
    const saved = new Set();
    const save = store.save.bind(store);
    store.save = (expected, id, changed, removed) => {
      const revision = save(expected, id, changed, removed);
      if (revision !== undefined)
        for (const record of changed)
          for (const value of Object.values(record)) saved.add(value);
      return revision;
    };
    const clients = Array.from({ length: 4 }, () => new SyncClient(store));
    const edits = new Map();
    for (let step = 0; step < 60; step += 1) {
      const client = clients[random(4)];
      if (random(3)) {
        const id = `t${random(3)}`;
        const field = ["title", "notes", "priority"][random(3)];
        const value = `${round}-${step}`;
        // The same client typing over its own unsent edit replaces it on purpose.
        for (const [other, edit] of edits)
          if (
            edit.client === client &&
            edit.id === id &&
            edit.field === field &&
            client.get(id)[field] === other
          )
            edits.delete(other);
        client.edit(id, { [field]: value });
        edits.set(value, { client, id, field });
      } else client.sync({ loseReply: random(4) === 0 });
    }
    for (let pass = 0; pass < 2; pass += 1)
      for (const client of clients) client.sync();
    const order = (records) =>
      JSON.stringify(
        records
          .map((record) => Object.entries(record).sort())
          .sort((x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1)),
      );
    for (const client of clients)
      assert.equal(order(client.records()), order(store.all().changed));
    for (const [value, { client }] of edits)
      assert.ok(
        saved.has(value) || client.conflicts.some(({ mine }) => mine === value),
        `edit ${value} vanished`,
      );
  }
});
