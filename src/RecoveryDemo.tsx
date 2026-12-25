import { useState } from "react";
import type { BrainData } from "./types";
import type { HistoryEntry } from "./history-model";
import { RECOVERIES, canRecover, runRecovery } from "./recoveries";

const describe = ({ kind, changes, undid }: HistoryEntry) =>
  undid
    ? `Change ${undid} undone`
    : kind === "edited"
      ? `Edited ${changes.map(({ field }) => field).join(", ")}`
      : kind === "deleted"
        ? "Deleted the task"
        : "Created the task";

/** Runs on a copy. The visitor's workspace is not changed. */
export default function RecoveryDemo({ data }: { data: BrainData }) {
  const [recovery, setRecovery] = useState(RECOVERIES[0]);
  const [replace, setReplace] = useState<string[]>([]);
  const run = canRecover(data)
    ? runRecovery(data, recovery, replace)
    : undefined;
  return (
    <>
      <p className="assistant-intro">
        An assistant makes a change you did not want, and you undo only that
        change. Every step is simulated. This runs on a copy, so your workspace
        stays as it is.
      </p>
      <label className="field assistant-choice">
        What went wrong?
        <select
          value={recovery.id}
          onChange={(event) => {
            setRecovery(
              RECOVERIES.find(({ id }) => id === event.target.value)!,
            );
            setReplace([]);
          }}
        >
          {RECOVERIES.map(({ id, title }) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      {!run ? (
        <p className="form-notice" role="status">
          This needs the original sample tasks. Reset the sample data in
          Settings to try it.
        </p>
      ) : (
        <>
          <ul className="assistant-edits">
            <li>{recovery.mistake.text}.</li>
            {recovery.later && <li>{recovery.later.text}.</li>}
            <li>You undo Claude&apos;s change.</li>
          </ul>
          <div className="assistant-compare" aria-live="polite">
            <section aria-label="History">
              <h2>History</h2>
              <ul className="assistant-calls assistant-history">
                {run.entries.map((entry) => (
                  <li key={entry.id}>
                    {entry.id}. {describe(entry)}
                    <span>{entry.source}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label="Result">
              <h2>Result</h2>
              {run.result.status === "refused" ? (
                <>
                  <p>
                    Nothing changed yet, because newer work is in the way. You
                    see both values:
                  </p>
                  <dl>
                    {run.result.newer.map(({ field, earlier, current }) => (
                      <div key={field}>
                        <dt>Current {field}</dt>
                        <dd>{String(current)}</dd>
                        <dt>Earlier {field}</dt>
                        <dd>{String(earlier)}</dd>
                      </div>
                    ))}
                  </dl>
                  <button
                    className="button secondary"
                    onClick={() =>
                      run.result.status === "refused" &&
                      setReplace(run.result.newer.map(({ field }) => field))
                    }
                  >
                    Use the earlier value
                  </button>
                </>
              ) : (
                <>
                  <p>
                    {recovery.mistake.patch
                      ? replace.length
                        ? "The earlier value is back, because you chose it."
                        : "The edit is undone. Your later note stays."
                      : run.identical
                        ? "The task is back with the same ID, content and place in the list."
                        : "The task is back."}
                  </p>
                  <dl>
                    <dt>Title</dt>
                    <dd>{String(run.task?.title)}</dd>
                    <dt>Priority</dt>
                    <dd>{String(run.task?.priority)}</dd>
                    <dt>Notes</dt>
                    <dd>{String(run.task?.notes)}</dd>
                  </dl>
                </>
              )}
            </section>
          </div>
          <p className="assistant-intro">
            This runs a small model written for this showcase, not the
            production code. In production, history starts on December 24, 2026.
            Edits are kept for 180 days and deleted records for one year.
          </p>
        </>
      )}
    </>
  );
}
