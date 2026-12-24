import { addDays, format } from "date-fns";
import type { BrainData } from "./types.ts";

/**
 * A fictional implementation consultancy with three fictional clients.
 * Dates are relative to the local day on first launch so every visitor gets a useful workspace.
 */
export function createDemoData(now = new Date()): BrainData {
  const day = (offset: number) => format(addDays(now, offset), "yyyy-MM-dd");
  const createdAt = addDays(now, -14).toISOString();
  const task = { priority: "normal", kind: "task", done: false } as const;

  return {
    projects: [
      {
        id: "fable-harbor",
        name: "Fable Harbor Logistics: Warehouse rollout",
        status: "Active",
        createdAt,
      },
      {
        id: "lantern-vale",
        name: "Lantern Vale Foods: Order integration",
        status: "Active",
        createdAt,
      },
      {
        id: "quillmoor",
        name: "Quillmoor Credit Union: Onboarding workflow",
        status: "Planned",
        createdAt,
      },
      {
        id: "playbook",
        name: "Delivery playbook",
        status: "Active",
        createdAt,
      },
    ],
    tasks: [
      {
        ...task,
        id: "fh-inventory-check",
        title: "Validate migrated inventory records",
        projectId: "fable-harbor",
        plannedDate: day(0),
        dueDate: day(0),
        priority: "high",
        category: "Project Work",
        createdAt,
        notes:
          "Compare record counts and unit totals for all three warehouses. The cutover rehearsal cannot start until these match.",
      },
      {
        ...task,
        id: "lv-field-mapping",
        title: "Get the order field mapping approved",
        projectId: "lantern-vale",
        plannedDate: day(0),
        dueDate: day(1),
        category: "Project Work",
        createdAt,
        notes:
          "Two fields are still open: delivery window and substitute item. The client's operations lead decides both.",
      },
      {
        ...task,
        id: "fh-label-mismatch",
        title: "Resolve the barcode label mismatch",
        projectId: "fable-harbor",
        plannedDate: day(-2),
        dueDate: day(-2),
        priority: "high",
        category: "Project Work",
        createdAt,
        notes:
          "Scanners at the north warehouse reject labels with a leading zero. Reproduced with the sample batch.",
      },
      {
        ...task,
        id: "lv-acceptance-plan",
        title: "Draft the user acceptance test plan",
        projectId: "lantern-vale",
        plannedDate: day(-2),
        dueDate: day(-2),
        category: "Project Work",
        createdAt,
      },
      {
        ...task,
        id: "fh-cutover-rehearsal",
        title: "Run the cutover rehearsal",
        projectId: "fable-harbor",
        dueDate: day(2),
        category: "Project Work",
        createdAt,
        notes: "Depends on the inventory validation and the label fix.",
      },
      {
        ...task,
        id: "fh-training-guide",
        title: "Prepare the floor supervisor training",
        projectId: "fable-harbor",
        plannedDate: day(1),
        dueDate: day(5),
        category: "Training",
        createdAt,
      },
      {
        ...task,
        id: "fh-go-live-decision",
        title: "Confirm go-live readiness with the client",
        projectId: "fable-harbor",
        dueDate: day(6),
        priority: "high",
        category: "Client Meeting",
        createdAt,
      },
      {
        ...task,
        id: "qm-intake-requirements",
        title: "Collect the intake requirements",
        projectId: "quillmoor",
        category: "Project Work",
        createdAt,
      },
      {
        ...task,
        id: "pb-support-handoff",
        title: "Write the support handoff checklist",
        projectId: "playbook",
        category: "Internal",
        createdAt,
      },
      {
        ...task,
        id: "fh-scope",
        title: "Agree the rollout scope and success measures",
        projectId: "fable-harbor",
        done: true,
        createdAt,
        completedAt: addDays(now, -9).toISOString(),
      },
      {
        ...task,
        id: "fh-status-update",
        title: "Send the weekly client status update",
        projectId: "fable-harbor",
        dueDate: day(0),
        dueTime: "16:15",
        kind: "reminder",
        createdAt,
      },
    ],
    events: [
      {
        id: "fh-inventory-session",
        title: "Inventory validation",
        projectId: "fable-harbor",
        taskId: "fh-inventory-check",
        date: day(0),
        startTime: "10:00",
        endTime: "11:30",
        kind: "work-session",
        category: "Project Work",
      },
      {
        id: "lv-mapping-review",
        title: "Lantern Vale mapping review",
        projectId: "lantern-vale",
        date: day(0),
        startTime: "14:00",
        endTime: "14:45",
        kind: "event",
        category: "Client Meeting",
      },
      {
        id: "fh-training-session",
        title: "Supervisor training preparation",
        projectId: "fable-harbor",
        taskId: "fh-training-guide",
        date: day(1),
        startTime: "09:30",
        endTime: "10:30",
        kind: "work-session",
        category: "Training",
        recurrence: { type: "weekly", weekdays: [] },
      },
      {
        id: "fh-steering-call",
        title: "Fable Harbor steering call",
        projectId: "fable-harbor",
        date: day(2),
        startTime: "15:00",
        endTime: "16:00",
        kind: "event",
        category: "Client Meeting",
      },
    ],
    notes: [
      {
        id: "fh-note",
        projectId: "fable-harbor",
        text: "The client wants one page each week: what moved, what is blocked, and what they need to decide.",
        createdAt,
      },
    ],
    preferences: {},
  };
}
