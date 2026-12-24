import { z } from "zod";
import {
  proposeChanges,
  resolveProposal,
  type BrainAction,
} from "./actions.ts";
import { occurrencesBetween } from "./calendar-model.ts";
import { effectiveDeadline, overdueTask, taskSearchText } from "./planner.ts";
import type { BrainData, CalendarEvent, Task } from "./types.ts";
import { TASK_NOTES_MAX_LENGTH, validDate, validTime } from "./validation.ts";

/**
 * The tools an assistant can call. Names and inputs follow the matching production tools.
 * The MCP server and the browser demo both run this file.
 */
const id = z.string().trim().min(1).max(200);
const text = z.string().trim().min(1).max(500);
const notes = z.string().max(TASK_NOTES_MAX_LENGTH);
const date = z.string().refine(validDate, "Use a valid YYYY-MM-DD date");
const time = z.string().refine(validTime, "Use HH:mm (00:00-23:59)");
const status = z.enum(["Active", "Planned", "Paused", "Completed", "Archived"]);
const change = {
  expected_revision: z.number().int().nonnegative(),
  request_id: z.uuid(),
};
const taskFields = {
  title: text,
  notes: notes.optional(),
  projectId: id.optional(),
  plannedDate: date.optional(),
  dueDate: date.optional(),
  priority: z.enum(["normal", "high"]).optional(),
  category: z.string().trim().min(1).max(80).optional(),
};
const blockFields = {
  title: text,
  date,
  startTime: time,
  endTime: time,
  kind: z.enum(["event", "work-session"]).optional(),
  taskId: id.optional(),
  projectId: id.optional(),
  notes: notes.optional(),
  category: z.string().trim().min(1).max(80).optional(),
};
const patch = <T extends z.ZodRawShape>(fields: T) =>
  z
    .strictObject(fields)
    .partial()
    .refine((value) => Object.keys(value).length > 0, "Provide a field");
const range = z
  .strictObject({ from: date, to: date })
  .refine(({ from, to }) => {
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
    return days >= 0 && days <= 30;
  }, "Choose a date range of one to 31 days");

export const toolDefinitions = {
  list_projects: {
    read: true,
    description: "List projects and their status.",
    schema: z.strictObject({}),
  },
  list_tasks: {
    read: true,
    description:
      "Search tasks by title or notes, project or completion. Reminders are excluded.",
    schema: z.strictObject({
      query: z.string().trim().max(200).optional(),
      project_id: id.optional(),
      done: z.boolean().optional(),
    }),
  },
  get_task: {
    read: true,
    description: "Read one task.",
    schema: z.strictObject({ id }),
  },
  find_overdue_tasks: {
    read: true,
    description:
      "Find open tasks past their deadline as of a date. A Saturday deadline counts from Monday.",
    schema: z.strictObject({ as_of: date }),
  },
  list_upcoming_deadlines: {
    read: true,
    description: "List open task deadlines in an inclusive date range.",
    schema: range,
  },
  list_calendar_blocks: {
    read: true,
    description:
      "List calendar blocks in an inclusive date range, with repeating blocks expanded.",
    schema: range,
  },
  update_project: {
    read: false,
    description: "Rename a project or change its status.",
    schema: z.strictObject({
      ...change,
      id,
      patch: patch({ name: text, status }),
    }),
  },
  create_task: {
    read: false,
    description:
      "Create one task. The planned date and the deadline are independent.",
    schema: z.strictObject({ ...change, id, ...taskFields }),
  },
  update_task: {
    read: false,
    description: "Change fields of one task. Omitted fields stay as they are.",
    schema: z.strictObject({ ...change, id, patch: patch(taskFields) }),
  },
  complete_task: {
    read: false,
    description: "Complete one task.",
    schema: z.strictObject({ ...change, id }),
  },
  reopen_task: {
    read: false,
    description: "Reopen one completed task.",
    schema: z.strictObject({ ...change, id }),
  },
  delete_task: {
    read: false,
    destructive: true,
    description:
      "Delete one task after an explicit request. Requires confirm_delete=true.",
    schema: z.strictObject({ ...change, id, confirm_delete: z.literal(true) }),
  },
  create_calendar_block: {
    read: false,
    description:
      "Reserve time on the calendar. Link a task to make it a work session.",
    schema: z.strictObject({ ...change, id, ...blockFields }),
  },
  update_calendar_block: {
    read: false,
    description: "Move or edit one calendar block.",
    schema: z.strictObject({ ...change, id, patch: patch(blockFields) }),
  },
} as const;
export type ToolName = keyof typeof toolDefinitions;
export type ToolResult = Record<string, unknown> & { revision: number };

export class ToolError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** One shared workspace. Every client connected to it sees the same revision. */
export interface Workspace {
  data: BrainData;
  revision: number;
  receipts: Map<string, { fingerprint: string; result: ToolResult }>;
}
export const createWorkspace = (data: BrainData): Workspace => ({
  data,
  revision: 0,
  receipts: new Map(),
});

type Input = Record<string, unknown> & { id: string; patch: object };
function actionFor(name: ToolName, input: Input): BrainAction {
  const { id, patch } = input;
  const fields: Record<string, unknown> = { ...input };
  delete fields.expected_revision;
  delete fields.request_id;
  switch (name) {
    case "update_project":
      return { entity: "projects", operation: "update", id, patch };
    case "create_task":
      return {
        entity: "tasks",
        operation: "create",
        value: {
          priority: "normal",
          ...fields,
          kind: "task",
          done: false,
          createdAt: new Date().toISOString(),
        } as Task,
      };
    case "update_task":
      return { entity: "tasks", operation: "update", id, patch };
    case "complete_task":
      return { entity: "tasks", operation: "complete", id };
    case "reopen_task":
      return { entity: "tasks", operation: "reopen", id };
    case "delete_task":
      return { entity: "tasks", operation: "delete", id };
    case "create_calendar_block":
      return {
        entity: "events",
        operation: "create",
        value: { kind: "event", ...fields } as CalendarEvent,
      };
    case "update_calendar_block":
      return { entity: "events", operation: "update", id, patch };
    default:
      throw new ToolError(400, "Unknown tool");
  }
}

function read(workspace: Workspace, name: ToolName, input: unknown) {
  const { data, revision } = workspace;
  const tasks = data.tasks.filter((task) => task.kind === "task");
  switch (name) {
    case "list_projects":
      return { revision, items: data.projects };
    case "get_task": {
      const { id } = input as { id: string };
      const task = tasks.find((task) => task.id === id);
      if (!task) throw new ToolError(404, "Task not found");
      return { revision, task };
    }
    case "list_tasks": {
      const { query, project_id, done } = input as {
        query?: string;
        project_id?: string;
        done?: boolean;
      };
      return {
        revision,
        items: tasks.filter(
          (task) =>
            (!query ||
              taskSearchText(task).includes(query.toLocaleLowerCase())) &&
            (project_id === undefined || task.projectId === project_id) &&
            (done === undefined || task.done === done),
        ),
      };
    }
    case "find_overdue_tasks": {
      const { as_of } = input as { as_of: string };
      return {
        revision,
        items: tasks.filter((task) => overdueTask(task, as_of)),
      };
    }
    case "list_upcoming_deadlines": {
      const { from, to } = input as { from: string; to: string };
      const deadline = (task: Task) => effectiveDeadline(task) ?? "";
      return {
        revision,
        items: tasks
          .filter(
            (task) =>
              !task.done && deadline(task) >= from && deadline(task) <= to,
          )
          .sort((a, b) => deadline(a).localeCompare(deadline(b))),
      };
    }
    case "list_calendar_blocks": {
      const { from, to } = input as { from: string; to: string };
      return { revision, items: occurrencesBetween(data.events, from, to) };
    }
    default:
      throw new ToolError(400, "Unknown tool");
  }
}

/** Validate and run one tool call. A failed call throws and changes nothing. */
export function callTool(
  workspace: Workspace,
  name: ToolName,
  input: unknown,
): ToolResult {
  if (!Object.hasOwn(toolDefinitions, name))
    throw new ToolError(400, "Unknown tool");
  const parsed = toolDefinitions[name].schema.safeParse(input);
  if (!parsed.success) {
    const { path, message } = parsed.error.issues[0];
    throw new ToolError(
      400,
      `${path.length ? `${path.join(".")}: ` : ""}${message}`,
    );
  }
  if (toolDefinitions[name].read) return read(workspace, name, parsed.data);

  const change = parsed.data as unknown as Input & {
    expected_revision: number;
    request_id: string;
  };
  const fingerprint = JSON.stringify([name, change]);
  const receipt = workspace.receipts.get(change.request_id);
  if (receipt) {
    if (receipt.fingerprint !== fingerprint)
      throw new ToolError(
        409,
        "This request ID was already used for a different change",
      );
    return {
      ...receipt.result,
      revision: workspace.revision,
      duplicate: true,
    };
  }
  if (change.expected_revision !== workspace.revision)
    throw new ToolError(
      409,
      `The workspace changed: revision ${workspace.revision}, not ${change.expected_revision}`,
    );

  // Reminders are not tasks here, so task tools cannot change them.
  if (
    /_task$/.test(name) &&
    name !== "create_task" &&
    !workspace.data.tasks.some((t) => t.id === change.id && t.kind === "task")
  )
    throw new ToolError(404, "Task not found");
  let next: BrainData;
  try {
    next = resolveProposal(
      workspace.data,
      proposeChanges(workspace.data, [actionFor(name, change)], "mcp"),
      "approve",
    );
  } catch (error) {
    if (error instanceof ToolError) throw error;
    throw new ToolError(
      400,
      error instanceof Error ? error.message : "Change could not be saved",
    );
  }
  if (next !== workspace.data) workspace.revision += 1;
  workspace.data = next;
  const result = {
    revision: workspace.revision,
    acceptedRevision: workspace.revision,
    duplicate: false,
    id: change.id,
  };
  workspace.receipts.set(change.request_id, { fingerprint, result });
  if (workspace.receipts.size > 1000)
    workspace.receipts.delete(workspace.receipts.keys().next().value!);
  return result;
}
