import { RecordStore, SyncClient, type SyncRecord } from "./sync-model.ts";
import type { BrainData, Task } from "./types.ts";
import { ToolError, callTool, createWorkspace } from "./workspace-tools.ts";

/** An open website tab and an assistant edit from the same starting point. The assistant saves first. */
export interface Collision {
  id: string;
  title: string;
  assistant: { id: string; patch: Record<string, unknown>; text: string };
  website: { id: string; patch: Record<string, unknown>; text: string };
}
const LABEL_FIX = "fh-label-mismatch";
export const COLLISIONS: Collision[] = [
  {
    id: "records",
    title: "Different tasks",
    assistant: {
      id: LABEL_FIX,
      patch: { priority: "normal" },
      text: 'Claude lowers the priority of "Resolve the barcode label mismatch"',
    },
    website: {
      id: "lv-acceptance-plan",
      patch: { title: "Draft and share the acceptance test plan" },
      text: 'You rename "Draft the user acceptance test plan"',
    },
  },
  {
    id: "details",
    title: "Different details of one task",
    assistant: {
      id: LABEL_FIX,
      patch: { priority: "normal" },
      text: "Claude lowers the task's priority",
    },
    website: {
      id: LABEL_FIX,
      patch: { notes: "Supplier confirmed: the zero is dropped on export." },
      text: "You add a note to the same task",
    },
  },
  {
    id: "same",
    title: "The same detail",
    assistant: {
      id: LABEL_FIX,
      patch: { title: "Fix the label export" },
      text: 'Claude renames the task to "Fix the label export"',
    },
    website: {
      id: LABEL_FIX,
      patch: { title: "Replace the scanner firmware" },
      text: 'You rename the same task to "Replace the scanner firmware"',
    },
  },
];

const holds = (record: SyncRecord | Task | undefined, patch: object) =>
  !!record &&
  Object.entries(patch).every(
    ([field, value]) => (record as Record<string, unknown>)[field] === value,
  );

/** Earlier behavior, using this demo's own tools: one revision covers the whole workspace. */
export function runBefore(data: BrainData, collision: Collision) {
  const workspace = createWorkspace(data);
  const send = ({ id, patch }: Collision["assistant"]) =>
    callTool(workspace, "update_task", {
      id,
      patch,
      expected_revision: 0,
      request_id: crypto.randomUUID(),
    });
  send(collision.assistant);
  try {
    send(collision.website);
    return { refused: false };
  } catch (error) {
    if (error instanceof ToolError && error.status === 409)
      return { refused: true };
    throw error;
  }
}

/** Behavior in production now, using the sync model: only a real overlap needs a decision. */
export function runReleased(data: BrainData, collision: Collision) {
  const store = new RecordStore(
    data.tasks.map((task) => ({ ...task }) as SyncRecord),
  );
  const website = new SyncClient(store);
  const assistant = new SyncClient(store);
  const whole = website.received;
  website.edit(collision.website.id, collision.website.patch);
  assistant.edit(collision.assistant.id, collision.assistant.patch);
  assistant.sync();
  website.sync();
  const saved = (edit: Collision["assistant"]) =>
    holds(
      store.all().changed.find(({ id }) => id === edit.id),
      edit.patch,
    );
  return {
    assistantSaved: saved(collision.assistant),
    websiteSaved: saved(collision.website),
    conflicts: website.conflicts,
    bytes: { whole, changes: website.received - whole },
  };
}
