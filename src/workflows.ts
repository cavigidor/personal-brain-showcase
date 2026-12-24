import { addDays, format, isWeekend, nextMonday, parseISO } from "date-fns";
import { minutes, timeFromMinutes } from "./calendar-model.ts";
import type { CalendarOccurrence } from "./calendar-model.ts";
import { effectiveDeadline } from "./planner.ts";
import type { Project, Task } from "./types.ts";
import type { ToolName, ToolResult } from "./workspace-tools.ts";

/**
 * Scripted assistant workflows. A fixed rule stands in for the AI model, so every run can be
 * repeated and tested. The tool calls, validation and revision checks are real.
 */
export type CallTool = (
  tool: ToolName,
  input: Record<string, unknown>,
) => Promise<ToolResult>;
export interface ToolCall {
  tool: ToolName;
  input: Record<string, unknown>;
}
export interface ProposedChange extends ToolCall {
  summary: string;
  reason: string;
}
export interface Clock {
  today: string;
  time: string;
}
export interface Workflow {
  id: string;
  title: string;
  request: string;
  reads: (clock: Clock) => ToolCall[];
  plan: (results: ToolResult[], clock: Clock) => Plan;
}
export interface Plan {
  changes: ProposedChange[];
  /** What the plan could not solve, for the person to decide. */
  open: string[];
}

const DAY = { start: "09:00", end: "17:00" };
const later = (date: string, days: number) =>
  format(addDays(parseISO(date), days), "yyyy-MM-dd");
const items = <T>(result: ToolResult) => result.items as T[];
const dayLabel = (date: string) => format(parseISO(date), "EEE MMM d");

/** First free time on a day, given the blocks already there. */
function findSlot(
  blocks: Pick<
    CalendarOccurrence,
    "occurrenceDate" | "startTime" | "endTime"
  >[],
  date: string,
  length: number,
  earliest = DAY.start,
) {
  const busy = blocks
    .filter((block) => block.occurrenceDate === date)
    .map((block) => [minutes(block.startTime), minutes(block.endTime)]);
  const first = Math.ceil(minutes(earliest) / 30) * 30;
  for (let start = first; start + length <= minutes(DAY.end); start += 30)
    if (busy.every(([from, to]) => start + length <= from || start >= to))
      return {
        date,
        startTime: timeFromMinutes(start),
        endTime: timeFromMinutes(start + length),
      };
}

const triage: Workflow = {
  id: "triage",
  title: "Delivery risk triage",
  request:
    "What is late or due in the next three days without time set aside for it? Reserve an hour for each, but don't move any deadlines.",
  reads: ({ today }) => [
    { tool: "find_overdue_tasks", input: { as_of: today } },
    {
      tool: "list_upcoming_deadlines",
      input: { from: today, to: later(today, 3) },
    },
    {
      tool: "list_calendar_blocks",
      input: { from: today, to: later(today, 6) },
    },
  ],
  plan: ([overdue, upcoming, calendar], { today, time }) => {
    const blocks = items<CalendarOccurrence>(calendar);
    const late = items<Task>(overdue).sort(
      (a, b) =>
        Number(b.priority === "high") - Number(a.priority === "high") ||
        a.dueDate!.localeCompare(b.dueDate!),
    );
    const reserved = [...blocks];
    const added = new Map<string, number>();
    const changes: ProposedChange[] = [];
    const open: string[] = [];
    for (const task of [...late, ...items<Task>(upcoming)]) {
      const isLate = late.includes(task);
      const deadline = effectiveDeadline(task)!;
      // A block that already ended today no longer sets time aside.
      if (
        blocks.some(
          (block) =>
            block.taskId === task.id &&
            (block.occurrenceDate > today || block.endTime > time) &&
            (isLate || block.occurrenceDate <= deadline),
        )
      )
        continue;
      // Weekdays only, and before the deadline if it is still ahead. Two new sessions a day if possible.
      const days = [0, 1, 2, 3, 4, 5, 6]
        .map((offset) => later(today, offset))
        .filter(
          (date) => !isWeekend(parseISO(date)) && (isLate || date <= deadline),
        );
      const quiet = days.filter((date) => (added.get(date) ?? 0) < 2);
      const slot = [...quiet, ...days]
        .map((date) =>
          findSlot(
            reserved,
            date,
            60,
            date === today && time > DAY.start ? time : DAY.start,
          ),
        )
        .find((found) => !!found);
      if (!slot) {
        open.push(
          `"${task.title}" is due ${dayLabel(task.dueDate!)} and has no free weekday hour`,
        );
        continue;
      }
      added.set(slot.date, (added.get(slot.date) ?? 0) + 1);
      reserved.push({
        ...slot,
        occurrenceDate: slot.date,
      } as CalendarOccurrence);
      const when = `${dayLabel(slot.date)}, ${slot.startTime}-${slot.endTime}`;
      const reason = isLate
        ? `Due ${dayLabel(task.dueDate!)} and still open`
        : `Due ${dayLabel(task.dueDate!)} with no time reserved`;
      changes.push({
        tool: "create_calendar_block",
        input: {
          id: `${task.id}-session-${slot.date}`,
          title: task.title,
          ...slot,
          kind: "work-session",
          taskId: task.id,
          projectId: task.projectId,
          category: task.category,
        },
        summary: `Reserve ${when} for "${task.title}"`,
        reason,
      });
      if (task.plannedDate !== slot.date)
        changes.push({
          tool: "update_task",
          input: { id: task.id, patch: { plannedDate: slot.date } },
          summary: `Plan "${task.title}" for ${dayLabel(slot.date)}`,
          reason: `Matches the reserved time. The deadline stays ${dayLabel(task.dueDate!)}`,
        });
    }
    return { changes, open };
  },
};

const CLIENT = "quillmoor";
const nextWeek = (today: string) => {
  const monday = format(nextMonday(parseISO(today)), "yyyy-MM-dd");
  return [0, 1, 2, 3, 4].map((offset) => later(monday, offset));
};
const kickoff: Workflow = {
  id: "kickoff",
  title: "Client kickoff plan",
  request:
    "Quillmoor signed today. Start the project and plan the kickoff for next week.",
  reads: ({ today }) => {
    const week = nextWeek(today);
    return [
      { tool: "list_projects", input: {} },
      { tool: "list_tasks", input: { project_id: CLIENT } },
      { tool: "list_calendar_blocks", input: { from: week[0], to: week[4] } },
    ];
  },
  plan: ([projects, tasks, calendar], { today }) => {
    const project = items<Project>(projects).find(({ id }) => id === CLIENT);
    if (!project)
      return { changes: [], open: ["The Quillmoor project no longer exists"] };
    const existing = new Map(items<Task>(tasks).map((task) => [task.id, task]));
    const blocks = items<CalendarOccurrence>(calendar);
    const [monday, tuesday, wednesday, thursday, friday] = nextWeek(today);
    const changes: ProposedChange[] = [];
    if (project.status !== "Active")
      changes.push({
        tool: "update_project",
        input: { id: CLIENT, patch: { status: "Active" } },
        summary: `Mark "${project.name}" as active`,
        reason: `It is ${project.status.toLowerCase()} and the client has signed`,
      });
    const slot = [tuesday, wednesday]
      .map((date) => findSlot(blocks, date, 90, "10:00"))
      .find((found) => !!found);
    if (slot && !blocks.some(({ id }) => id === "qm-kickoff-workshop"))
      changes.push({
        tool: "create_calendar_block",
        input: {
          id: "qm-kickoff-workshop",
          title: "Quillmoor kickoff workshop",
          ...slot,
          kind: "event",
          projectId: CLIENT,
          category: "Client Meeting",
        },
        summary: `Hold ${dayLabel(slot.date)}, ${slot.startTime}-${slot.endTime} for the kickoff workshop`,
        reason: "First free 90 minutes from 10:00 on Tuesday or Wednesday",
      });
    const newTasks = [
      {
        id: "qm-kickoff-agenda",
        title: "Prepare the kickoff agenda",
        plannedDate: monday,
        dueDate: monday,
        reason: "Ready the day before the workshop",
      },
      {
        id: "qm-current-process",
        title: "Map the current intake process",
        plannedDate: wednesday,
        dueDate: thursday,
        reason: "The requirements build on it",
      },
    ];
    for (const { reason, ...task } of newTasks)
      if (!existing.has(task.id))
        changes.push({
          tool: "create_task",
          input: { ...task, projectId: CLIENT, category: "Project Work" },
          summary: `Add "${task.title}", due ${dayLabel(task.dueDate)}`,
          reason,
        });
    const requirements = existing.get("qm-intake-requirements");
    if (requirements && !requirements.done && !requirements.dueDate)
      changes.push({
        tool: "update_task",
        input: {
          id: requirements.id,
          patch: { plannedDate: thursday, dueDate: friday },
        },
        summary: `Date "${requirements.title}": plan ${dayLabel(thursday)}, due ${dayLabel(friday)}`,
        reason: "It has no dates yet",
      });
    return { changes, open: [] };
  },
};

export const WORKFLOWS = [triage, kickoff];

/** Step 1 and 2: read, then propose. Nothing is changed. */
export async function prepare(
  workflow: Workflow,
  clock: Clock,
  callTool: CallTool,
) {
  const reads: (ToolCall & { result: ToolResult })[] = [];
  for (const call of workflow.reads(clock))
    reads.push({ ...call, result: await callTool(call.tool, call.input) });
  const { revision } = reads[0].result;
  if (reads.some(({ result }) => result.revision !== revision))
    throw new Error(
      "The workspace changed while it was being read. Try again.",
    );
  return {
    reads,
    revision,
    ...workflow.plan(
      reads.map(({ result }) => result),
      clock,
    ),
  };
}

/** Step 3: send the approved changes one at a time. Stops at the first refusal. */
export async function execute(
  changes: ProposedChange[],
  revision: number,
  callTool: CallTool,
  onSaved: (change: ProposedChange, result: ToolResult) => void = () => {},
) {
  for (const change of changes) {
    const result = await callTool(change.tool, {
      ...change.input,
      expected_revision: revision,
      request_id: crypto.randomUUID(),
    });
    revision = result.revision;
    onSaved(change, result);
  }
  return revision;
}

/** Step 4: read every changed record again and compare it with what was approved. */
export async function verify(changes: ProposedChange[], callTool: CallTool) {
  const checks: { change: ProposedChange; matches: boolean }[] = [];
  for (const change of changes) {
    const { patch, ...input } = change.input;
    const expected = (patch ?? input) as Record<string, unknown>;
    let saved: unknown;
    if (change.tool === "update_project")
      saved = items<Project>(await callTool("list_projects", {})).find(
        ({ id }) => id === input.id,
      );
    else if (change.tool === "create_calendar_block")
      saved = items<CalendarOccurrence>(
        await callTool("list_calendar_blocks", {
          from: input.date,
          to: input.date,
        }),
      ).find(({ id }) => id === input.id);
    else saved = (await callTool("get_task", { id: input.id })).task;
    checks.push({
      change,
      matches:
        !!saved &&
        Object.entries(expected).every(
          ([key, value]) => (saved as Record<string, unknown>)[key] === value,
        ),
    });
  }
  return checks;
}
