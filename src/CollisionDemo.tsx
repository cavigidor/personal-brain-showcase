import { useState } from "react";
import type { BrainData } from "./types";
import { COLLISIONS, runBefore, runReleased } from "./collisions";

const size = (bytes: number) =>
  bytes < 1000 ? `${bytes} bytes` : `${(bytes / 1000).toFixed(1)} KB`;

/** Runs on a copy. The visitor's workspace is not changed. */
export default function CollisionDemo({ data }: { data: BrainData }) {
  const [collision, setCollision] = useState(COLLISIONS[0]);
  const available = [collision.assistant, collision.website].every(({ id }) =>
    data.tasks.some((task) => task.id === id),
  );
  const before = available ? runBefore(data, collision) : undefined;
  const released = available ? runReleased(data, collision) : undefined;
  return (
    <>
      <p className="assistant-intro">
        You and an assistant edit at the same moment, from the same starting
        point. The assistant saves first. Both edits are simulated. This runs on
        a copy, so your workspace stays as it is.
      </p>
      <label className="field assistant-choice">
        What do you both edit?
        <select
          value={collision.id}
          onChange={(event) =>
            setCollision(
              COLLISIONS.find(({ id }) => id === event.target.value)!,
            )
          }
        >
          {COLLISIONS.map(({ id, title }) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </label>
      {!before || !released ? (
        <p className="form-notice" role="status">
          This needs the original sample tasks. Reset the sample data in
          Settings to try it.
        </p>
      ) : (
        <>
          <ul className="assistant-edits">
            <li>{collision.assistant.text}.</li>
            <li>{collision.website.text}.</li>
          </ul>
          <div className="assistant-compare" aria-live="polite">
            <section aria-label="Before">
              <h2>Before</h2>
              <p>
                {before.refused
                  ? "Your edit is refused, because something in the workspace changed. You compare both copies and choose."
                  : "Both edits are saved."}
              </p>
              <small>The website downloads the whole workspace again.</small>
            </section>
            <section aria-label="Released">
              <h2>
                Released <span>Since December 24, 2026</span>
              </h2>
              {released.conflicts.length ? (
                <>
                  <p>
                    Claude's version stays in use. Yours is kept until you
                    choose:
                  </p>
                  <dl>
                    {released.conflicts.map(({ detail, mine, shared }) => (
                      <div key={detail}>
                        <dt>Shared {detail}</dt>
                        <dd>{String(shared)}</dd>
                        <dt>Your {detail}</dt>
                        <dd>{String(mine)}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              ) : (
                <p>
                  {released.assistantSaved && released.websiteSaved
                    ? "Both edits are saved. Nobody has to choose."
                    : "An edit is missing."}
                </p>
              )}
              <small>
                The website downloads {size(released.bytes.changes)} of changes.
                All sample tasks together are {size(released.bytes.whole)}.
              </small>
            </section>
          </div>
          <p className="assistant-intro">
            &ldquo;Before&rdquo; runs this demo's own tools, which keep the
            earlier check. &ldquo;Released&rdquo; runs a small model written for
            this showcase, not the production code.
          </p>
        </>
      )}
    </>
  );
}
