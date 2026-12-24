import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import type { Task } from "./types";
import { TASK_NOTES_MAX_LENGTH } from "./validation";

type Props = {
  task: Task;
  onClose: () => void;
  onEdit: () => void;
  onSaveNotes: (notes: string, original: string) => void;
  returnFocus: HTMLElement | null;
};

export default function TaskDetailsDialog({
  task,
  onClose,
  onEdit,
  onSaveNotes,
  returnFocus,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null),
    heading = useId();
  const [notes, setNotes] = useState(() => ({
    value: task.notes ?? "",
    baseline: task.notes ?? "",
  }));
  const [notesError, setNotesError] = useState("");
  const conflict = notes.baseline !== (task.notes ?? "");
  useEffect(() => {
    const next = task.notes ?? "";
    setNotes((old) =>
      old.baseline === next
        ? old
        : old.value === old.baseline || old.value === next
          ? { value: next, baseline: next }
          : old,
    );
  }, [task.notes]);
  useEffect(() => {
    const el = dialog.current!,
      trigger = returnFocus || (document.activeElement as HTMLElement | null);
    el.showModal();
    const close = () => onClose();
    el.addEventListener("cancel", close);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el.removeEventListener("cancel", close);
      el.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, [onClose, returnFocus]);
  useEffect(() => {
    const el = dialog.current;
    el?.querySelector<HTMLElement>("textarea")?.focus();
    if (el) el.scrollTop = 0;
  }, []);
  return (
    <dialog
      ref={dialog}
      className="modal task-details-dialog task-notes-dialog"
      aria-labelledby={heading}
      onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        const controls = Array.from(
          e.currentTarget.querySelectorAll<HTMLElement>(
            "button:not(:disabled),a[href],textarea:not(:disabled),input:not(:disabled),summary",
          ),
        ).filter((el) => el.getClientRects().length);
        if (!controls.length) return;
        e.preventDefault();
        const index = controls.indexOf(document.activeElement as HTMLElement);
        controls[
          index < 0
            ? e.shiftKey
              ? controls.length - 1
              : 0
            : (index + (e.shiftKey ? -1 : 1) + controls.length) %
              controls.length
        ]?.focus();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <div className="modal-head">
        <div>
          <h2 id={heading}>{task.title}</h2>
        </div>
        <button
          data-close
          className="icon-action"
          aria-label="Close notes"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      <form
        className="task-notes-form"
        onSubmit={(event) => {
          event.preventDefault();
          setNotesError("");
          try {
            onSaveNotes(notes.value, notes.baseline);
          } catch (error) {
            setNotesError(
              error instanceof Error
                ? error.message
                : "Notes could not be saved.",
            );
          }
        }}
      >
        <label className="field">
          Notes / Comments (optional)
          <textarea
            rows={5}
            maxLength={TASK_NOTES_MAX_LENGTH}
            value={notes.value}
            onChange={(event) => {
              setNotes((old) => ({ ...old, value: event.target.value }));
              setNotesError("");
            }}
          />
        </label>
        {(conflict || notesError) && (
          <p className="form-notice" role="alert">
            {conflict
              ? "Notes changed elsewhere. Copy your draft, then close and reopen this popup to review the saved notes."
              : notesError}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onEdit}>
            Edit Details
          </button>
          <button type="submit" className="button primary" disabled={conflict}>
            Save Notes
          </button>
        </div>
      </form>
    </dialog>
  );
}
