export type View =
  | "Overview"
  | "Today"
  | "Calendar"
  | "To-Dos"
  | "Reminders"
  | "Projects"
  | "Inbox"
  | "Assistant";
export type Period = "Day" | "Week" | "Month" | "Year";
export type ProjectStatus =
  "Active" | "Planned" | "Paused" | "Completed" | "Archived";
export type Priority = "normal" | "high";
export interface Project {
  id: string;
  name: string;
  status: ProjectStatus;
  createdAt: string;
}
export interface Task {
  notes?: string;
  plannedDate?: string;
  category?: ActivityCategory;
  id: string;
  title: string;
  projectId?: string;
  dueDate?: string;
  dueTime?: string;
  priority: Priority;
  done: boolean;
  kind: "task" | "reminder";
  originalInput?: string;
  createdAt: string;
  completedAt?: string;
}
export type ActivityCategory = string;
export interface CalendarRecurrence {
  type: "daily" | "weekly" | "weekdays";
  weekdays: number[];
}
export interface CalendarEvent {
  projectId?: string;
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  kind: "event" | "work-session";
  taskId?: string;
  checkIn?: "worked" | "skipped";
  category?: ActivityCategory;
  notes?: string;
  completed?: boolean;
  recurrence?: CalendarRecurrence;
  excludedDates?: string[];
  seriesId?: string;
  originalDate?: string;
}
export interface Note {
  id: string;
  text: string;
  originalInput?: string;
  createdAt: string;
  projectId?: string;
}
export interface CalendarVisibility {
  groups?: Record<string, boolean>;
  projects?: Record<string, boolean>;
}
export interface Preferences {
  calendarVisibility?: CalendarVisibility;
}
export type ChangeSource = "dashboard" | "mcp";
export interface ChangeRecord {
  revision: string;
  at: string;
  source: ChangeSource;
  entity:
    "tasks" | "events" | "projects" | "notes" | "preferences" | "document";
  itemId: string;
  operation:
    "create" | "update" | "delete" | "complete" | "reopen" | "undo" | "restore";
  fields: string[];
}
export interface ChangeTracking {
  revision: string;
  history: ChangeRecord[];
}
export interface BrainData {
  changeTracking?: ChangeTracking;
  projects: Project[];
  tasks: Task[];
  events: CalendarEvent[];
  notes: Note[];
  preferences: Preferences;
}
