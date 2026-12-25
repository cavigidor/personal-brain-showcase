/**
 * A small model of version history and recovery, written for this showcase.
 * Production has worked this way since December 24, 2026, with its own code and database (see docs/STATUS.md).
 */
export interface HistoryRecord {
  id: string;
  [field: string]: unknown;
}
export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}
export interface HistoryEntry {
  id: number;
  recordId: string;
  kind: "created" | "edited" | "deleted";
  /** Which client made the change. */
  source: string;
  /** Only the fields an edit touched, with their earlier and later values. */
  changes: FieldChange[];
  /** The whole record and its place in the list, kept when it is deleted. */
  deleted?: { record: HistoryRecord; position: number };
  /** The entry this change undid. */
  undid?: number;
}
/** A field that changed again after the entry being undone. */
export interface Newer {
  field: string;
  earlier: unknown;
  current: unknown;
}
export type UndoResult =
  | { status: "restored"; entry: HistoryEntry }
  | { status: "nothing to undo" }
  | { status: "refused"; reason: string; newer: Newer[] };

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
/** Fields that only make sense together are undone together. */
const TOGETHER = [
  ["done", "completedAt"],
  ["dueDate", "dueTime"],
];
const partners = (field: string) =>
  TOGETHER.find((group) => group.includes(field)) ?? [field];

export class HistoryStore {
  readonly entries: HistoryEntry[] = [];
  private rows: HistoryRecord[];
  private receipts = new Map<string, UndoResult>();

  constructor(records: HistoryRecord[]) {
    this.rows = structuredClone(records);
  }
  records() {
    return structuredClone(this.rows);
  }
  get(id: string) {
    return structuredClone(this.rows.find((record) => record.id === id));
  }
  create(source: string, record: HistoryRecord) {
    if (this.get(record.id)) throw new Error("This ID is already in use.");
    this.rows.push(structuredClone(record));
    return this.log({ recordId: record.id, kind: "created", source });
  }
  edit(source: string, id: string, patch: Record<string, unknown>) {
    return this.write(source, id, patch);
  }
  remove(source: string, id: string) {
    const position = this.rows.findIndex((record) => record.id === id);
    if (position < 0) throw new Error("Record not found.");
    const [record] = this.rows.splice(position, 1);
    return this.log({
      recordId: id,
      kind: "deleted",
      source,
      deleted: { record, position },
    });
  }
  /**
   * Undo one recorded change as a new change. Later edits to other fields stay.
   * If a field changed again since, nothing happens unless the caller names it in `replace`.
   */
  undo(
    source: string,
    entryId: number,
    requestId: string,
    replace: string[] = [],
  ): UndoResult {
    const receipt = this.receipts.get(requestId);
    if (receipt) return structuredClone(receipt);
    const result = this.attempt(source, entryId, replace);
    if (result.status === "restored") this.receipts.set(requestId, result);
    return structuredClone(result);
  }
  private attempt(
    source: string,
    entryId: number,
    replace: string[],
  ): UndoResult {
    const refused = (reason: string, newer: Newer[] = []) =>
      ({ status: "refused", reason, newer }) as const;
    const entry = this.entries.find(({ id }) => id === entryId);
    if (!entry) return refused("This change is not in the history.");
    const current = this.get(entry.recordId);
    if (entry.kind === "created")
      return refused("Undoing a creation would be a deletion.");
    if (entry.deleted) {
      if (current) return refused("This record exists again.");
      const { record, position } = entry.deleted;
      this.rows.splice(position, 0, structuredClone(record));
      return {
        status: "restored",
        entry: this.log({
          recordId: record.id,
          kind: "created",
          source,
          undid: entry.id,
        }),
      };
    }
    if (!current) return refused("Bring the deleted record back first.");
    const open = entry.changes.filter(
      ({ field, before }) => !same(current[field], before),
    );
    if (!open.length) return { status: "nothing to undo" };
    const newer = open
      .filter(({ field, after }) => !same(current[field], after))
      .map(({ field, before }) => ({
        field,
        earlier: before,
        current: current[field],
      }));
    if (newer.some(({ field }) => !replace.includes(field)))
      return refused("A newer change is in the way.", newer);
    const patch = Object.fromEntries(
      open.map(({ field, before }) => [field, before]),
    );
    return {
      status: "restored",
      entry: this.write(source, entry.recordId, patch, entry.id),
    };
  }
  private write(
    source: string,
    id: string,
    patch: Record<string, unknown>,
    undid?: number,
  ) {
    const position = this.rows.findIndex((record) => record.id === id);
    if (position < 0) throw new Error("Record not found.");
    const old = this.rows[position];
    const next: HistoryRecord = { ...old, ...structuredClone(patch), id };
    const touched = Object.keys(patch).filter(
      (field) => !same(old[field], next[field]),
    );
    const fields = [...new Set(touched.flatMap(partners))];
    const changes = fields.map((field) => ({
      field,
      before: old[field],
      after: next[field],
    }));
    this.rows[position] = next;
    return this.log({ recordId: id, kind: "edited", source, changes, undid });
  }
  private log(
    entry: Omit<HistoryEntry, "id" | "changes"> & { changes?: FieldChange[] },
  ) {
    const saved = { changes: [], ...entry, id: this.entries.length + 1 };
    this.entries.push(saved);
    return saved;
  }
}
