/**
 * A small model of incremental sync and conflict handling, written for this showcase.
 * Production has worked this way since December 24, 2026, with its own code (see docs/STATUS.md).
 * The rest of this demo keeps the earlier check, one revision for everything, and does not use this file.
 */
export interface SyncRecord {
  id: string;
  [field: string]: unknown;
}
export interface Changes {
  revision: number;
  changed: SyncRecord[];
  removed: string[];
}
export interface Conflict {
  id: string;
  /** The detail edited in two places, or "record" when one side deleted it. */
  detail: string;
  mine: unknown;
  shared: unknown;
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** The shared side. Each row remembers the revision that last changed it. */
export class RecordStore {
  revision = 0;
  private rows = new Map<string, { record: SyncRecord; revision: number }>();
  private deletions = new Map<string, number>();
  private receipts = new Map<string, number>();

  constructor(records: SyncRecord[] = []) {
    for (const record of records)
      this.rows.set(record.id, {
        record: structuredClone(record),
        revision: 0,
      });
  }
  all(): Changes {
    return {
      revision: this.revision,
      changed: [...this.rows.values()].map(({ record }) =>
        structuredClone(record),
      ),
      removed: [],
    };
  }
  /** Only what is newer than the revision a client already has. */
  changesSince(revision: number): Changes {
    return {
      revision: this.revision,
      changed: [...this.rows.values()]
        .filter((row) => row.revision > revision)
        .map(({ record }) => structuredClone(record)),
      removed: [...this.deletions]
        .filter(([, deletedAt]) => deletedAt > revision)
        .map(([id]) => id),
    };
  }
  /** All or nothing. Returns undefined when someone else saved first. */
  save(
    expected: number,
    requestId: string,
    changed: SyncRecord[],
    removed: string[],
  ): number | undefined {
    const receipt = this.receipts.get(requestId);
    if (receipt !== undefined) return receipt;
    if (expected !== this.revision) return undefined;
    this.revision += 1;
    for (const record of changed) {
      this.rows.set(record.id, {
        record: structuredClone(record),
        revision: this.revision,
      });
      this.deletions.delete(record.id);
    }
    for (const id of removed) {
      this.rows.delete(id);
      this.deletions.set(id, this.revision);
    }
    this.receipts.set(requestId, this.revision);
    return this.revision;
  }
}

/** Fields that only make sense together count as one detail. */
const TOGETHER = [["date", "startTime", "endTime"]];
function details(...records: SyncRecord[]) {
  const fields = new Set(records.flatMap((record) => Object.keys(record)));
  const groups = TOGETHER.filter((group) =>
    group.some((field) => fields.has(field)),
  );
  return [
    ...groups,
    ...[...fields]
      .filter((field) => !groups.some((group) => group.includes(field)))
      .map((field) => [field]),
  ];
}

/** Compare both copies with the last version they had in common. */
export function mergeRecord(
  base: SyncRecord | undefined,
  mine: SyncRecord | undefined,
  shared: SyncRecord | undefined,
): { record: SyncRecord | undefined; conflicts: Conflict[] } {
  if (same(mine, base) || same(mine, shared))
    return { record: shared, conflicts: [] };
  if (same(shared, base)) return { record: mine, conflicts: [] };
  const id = (mine ?? shared)!.id;
  if (!base || !mine || !shared)
    return {
      record: shared,
      conflicts: [
        { id, detail: "record", mine: mine ?? null, shared: shared ?? null },
      ],
    };

  const record: SyncRecord = { ...shared };
  const conflicts: Conflict[] = [];
  for (const fields of details(base, mine, shared)) {
    const pick = (from: SyncRecord) => fields.map((field) => from[field]);
    if (same(pick(mine), pick(base)) || same(pick(mine), pick(shared)))
      continue;
    if (same(pick(shared), pick(base))) {
      for (const field of fields)
        if (field in mine) record[field] = mine[field];
        else delete record[field];
    } else {
      const value = (from: SyncRecord) =>
        fields.length === 1
          ? (from[fields[0]] ?? null)
          : Object.fromEntries(
              fields.map((field) => [field, from[field] ?? null]),
            );
      conflicts.push({
        id,
        detail: fields.join(", "),
        mine: value(mine),
        shared: value(shared),
      });
    }
  }
  return { record, conflicts };
}

/** One website tab. It edits its own copy first and shares the edit when it syncs. */
export class SyncClient {
  revision = 0;
  received = 0;
  conflicts: Conflict[] = [];
  private base = new Map<string, SyncRecord>();
  private local = new Map<string, SyncRecord>();
  private pending?: {
    id: string;
    expected: number;
    changed: SyncRecord[];
    removed: string[];
  };
  private store: RecordStore;

  constructor(store: RecordStore) {
    this.store = store;
    this.receive(store.all());
  }
  get(id: string) {
    return this.local.get(id);
  }
  records() {
    return [...this.local.values()];
  }
  put(record: SyncRecord) {
    this.local.set(record.id, structuredClone(record));
  }
  edit(id: string, patch: Record<string, unknown>) {
    this.put({ ...this.local.get(id)!, ...patch, id });
  }
  remove(id: string) {
    this.local.delete(id);
  }
  /** Send first. If someone else saved in between, combine and send again. */
  sync({ loseReply = false } = {}) {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const next = this.pending ?? this.unsent();
      if (!next) return this.receive(this.store.changesSince(this.revision));
      // The same request ID is used until the save is confirmed.
      this.pending = next;
      const revision = this.store.save(
        next.expected,
        next.id,
        next.changed,
        next.removed,
      );
      if (loseReply) return;
      this.pending = undefined;
      // Loading the changes also confirms this client's own save.
      this.receive(this.store.changesSince(this.revision));
      if (revision !== undefined && !this.unsent()) return;
    }
    throw new Error(
      "Other clients keep saving. The edit stays on this device.",
    );
  }
  private unsent() {
    const changed = [...this.local.values()].filter(
      (record) => !same(record, this.base.get(record.id)),
    );
    const removed = [...this.base.keys()].filter((id) => !this.local.has(id));
    return changed.length || removed.length
      ? {
          id: crypto.randomUUID(),
          expected: this.revision,
          changed: structuredClone(changed),
          removed,
        }
      : undefined;
  }
  private receive(changes: Changes) {
    this.received += JSON.stringify(changes).length;
    const shared = new Map<string, SyncRecord | undefined>([
      ...changes.changed.map((record) => [record.id, record] as const),
      ...changes.removed.map((id) => [id, undefined] as const),
    ]);
    for (const [id, theirs] of shared) {
      const merged = mergeRecord(this.base.get(id), this.local.get(id), theirs);
      // The version not used is kept before anything is replaced.
      this.conflicts.push(...merged.conflicts);
      if (merged.record) this.local.set(id, structuredClone(merged.record));
      else this.local.delete(id);
      if (theirs) this.base.set(id, theirs);
      else this.base.delete(id);
    }
    this.revision = changes.revision;
  }
}
