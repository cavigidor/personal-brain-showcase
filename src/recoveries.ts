import { HistoryStore, type HistoryRecord } from "./history-model.ts";
import type { BrainData } from "./types.ts";

/** An assistant makes a change the owner did not want. Work may continue before it is undone. */
export interface Recovery {
  id: string;
  title: string;
  mistake: { text: string; patch?: Record<string, unknown> };
  later?: { text: string; patch: Record<string, unknown> };
}
export const RECOVERY_TASK = "fh-label-mismatch";
export const RECOVERIES: Recovery[] = [
  {
    id: "edit",
    title: "One wrong edit",
    mistake: {
      text: "Claude lowers the task's priority by mistake",
      patch: { priority: "normal" },
    },
    later: {
      text: "You add a note to the same task",
      patch: { notes: "Supplier confirmed: the zero is dropped on export." },
    },
  },
  {
    id: "deletion",
    title: "A deleted task",
    mistake: { text: "Claude deletes the task" },
  },
  {
    id: "newer",
    title: "A change with newer work on top",
    mistake: {
      text: 'Claude renames the task to "Fix the label export"',
      patch: { title: "Fix the label export" },
    },
    later: {
      text: 'You rename it to "Replace the scanner firmware"',
      patch: { title: "Replace the scanner firmware" },
    },
  },
];

export const canRecover = (data: BrainData) =>
  data.tasks.some(({ id }) => id === RECOVERY_TASK);

/** Undo the mistake. `replace` is the owner's choice to put back a value that changed again. */
export function runRecovery(
  data: BrainData,
  { mistake, later }: Recovery,
  replace: string[] = [],
) {
  const store = new HistoryStore(
    data.tasks.map((task) => ({ ...task }) as HistoryRecord),
  );
  const original = store.records();
  const entry = mistake.patch
    ? store.edit("Claude", RECOVERY_TASK, mistake.patch)
    : store.remove("Claude", RECOVERY_TASK);
  if (later) store.edit("Website", RECOVERY_TASK, later.patch);
  const result = store.undo("Website", entry.id, "undo-1", replace);
  return {
    result,
    entries: store.entries,
    task: store.get(RECOVERY_TASK),
    original: original.find(({ id }) => id === RECOVERY_TASK),
    /** Everything is as it was before the mistake, including the order. */
    identical: JSON.stringify(store.records()) === JSON.stringify(original),
  };
}
