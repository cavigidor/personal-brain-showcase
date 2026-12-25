import { useRef, useState } from "react";
import { format } from "date-fns";
import { Check, X } from "lucide-react";
import CollisionDemo from "./CollisionDemo";
import RecoveryDemo from "./RecoveryDemo";
import type { BrainData } from "./types";
import {
  WORKFLOWS,
  execute,
  prepare,
  verify,
  type CallTool,
  type ToolCall,
  type Workflow,
} from "./workflows";
import {
  callTool,
  createWorkspace,
  type ToolResult,
  type Workspace,
} from "./workspace-tools";

type Prepared = Awaited<ReturnType<typeof prepare>>;
type Run = Prepared & {
  workflow: Workflow;
  workspace: Workspace;
  /** The data the proposal was based on. */
  basis: BrainData;
  declined?: boolean;
  saved?: { call: ToolCall; revision: number }[];
  checks?: Awaited<ReturnType<typeof verify>>;
};

const resultCount = (result: ToolResult) =>
  Array.isArray(result.items) ? `${result.items.length} found` : "1 found";

export default function AssistantDemo({
  data,
  now,
  onSaved,
}: {
  data: BrainData;
  now: Date;
  onSaved: (next: BrainData, message: string) => void;
}) {
  const [selected, setSelected] = useState(WORKFLOWS[0]);
  const [model, setModel] = useState<"collisions" | "recovery">();
  const [run, setRun] = useState<Run>();
  const [error, setError] = useState("");
  const busy = useRef(false);
  const caller =
    (workspace: Workspace): CallTool =>
    async (tool, input) =>
      callTool(workspace, tool, input);
  const guarded = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setError("");
    try {
      await work();
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
    } finally {
      busy.current = false;
    }
  };
  const start = () =>
    guarded(async () => {
      const workspace = createWorkspace(data);
      const prepared = await prepare(
        selected,
        { today: format(now, "yyyy-MM-dd"), time: format(now, "HH:mm") },
        caller(workspace),
      );
      setRun({ ...prepared, workflow: selected, workspace, basis: data });
    });
  const approve = () =>
    guarded(async () => {
      if (!run) return;
      if (run.basis !== data) {
        setRun(undefined);
        throw new Error(
          "The workspace changed after these changes were proposed. Nothing was saved. Run the workflow again.",
        );
      }
      const saved: NonNullable<Run["saved"]> = [];
      const call = caller(run.workspace);
      try {
        await execute(run.changes, run.revision, call, (change, result) =>
          saved.push({ call: change, revision: result.revision }),
        );
      } finally {
        if (saved.length)
          onSaved(
            run.workspace.data,
            `${saved.length} ${saved.length === 1 ? "change" : "changes"} saved`,
          );
      }
      const checks = await verify(run.changes, call);
      setRun({ ...run, saved, checks });
    });
  const choose = (workflow: Workflow) => {
    setSelected(workflow);
    setModel(undefined);
    setRun(undefined);
    setError("");
  };
  const waiting = run && !run.saved && !run.declined && run.changes.length > 0;

  return (
    <div className="assistant-demo">
      <div className="filter-row" role="group" aria-label="Demonstration">
        {WORKFLOWS.map((workflow) => (
          <button
            key={workflow.id}
            className={`filter-pill ${!model && selected === workflow ? "on" : ""}`}
            aria-pressed={!model && selected === workflow}
            onClick={() => choose(workflow)}
          >
            {workflow.title}
          </button>
        ))}
        {(
          [
            ["collisions", "Two edits at once"],
            ["recovery", "Undo one change"],
          ] as const
        ).map(([id, title]) => (
          <button
            key={id}
            className={`filter-pill ${model === id ? "on" : ""}`}
            aria-pressed={model === id}
            onClick={() => setModel(id)}
          >
            {title}
          </button>
        ))}
      </div>
      {model === "collisions" ? (
        <CollisionDemo data={data} />
      ) : model === "recovery" ? (
        <RecoveryDemo data={data} />
      ) : (
        <>
          <p className="assistant-intro">
            See how an AI assistant works with this workspace: it reads,
            proposes, waits for approval, saves and checks. A fixed script
            stands in for the AI model here, and nothing connects to ChatGPT,
            Claude or the production system. The tools and their checks are the
            ones the MCP server runs.
          </p>
          <blockquote className="assistant-request">
            {selected.request}
          </blockquote>
          {!waiting && (
            <button className="button primary" onClick={start}>
              {run ? "Run again" : "Run workflow"}
            </button>
          )}
          {error && (
            <p className="form-notice" role="alert">
              {error}
            </p>
          )}
          {run && (
            <ol className="assistant-steps" aria-live="polite">
              <li>
                <h2>Read</h2>
                <ul className="assistant-calls">
                  {run.reads.map(({ tool, input, result }) => (
                    <li key={tool}>
                      <code>
                        {tool} {JSON.stringify(input)}
                      </code>
                      <span>{resultCount(result)}</span>
                    </li>
                  ))}
                </ul>
              </li>
              <li>
                <h2>Propose</h2>
                {run.changes.length ? (
                  <ul className="assistant-changes">
                    {run.changes.map((change) => (
                      <li key={`${change.tool}-${change.input.id}`}>
                        {change.summary}
                        <small>{change.reason}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No changes to propose.</p>
                )}
                {run.open.map((item) => (
                  <p key={item}>Still open: {item}.</p>
                ))}
                {waiting && (
                  <div className="assistant-actions">
                    <button className="button primary" onClick={approve}>
                      Approve {run.changes.length}{" "}
                      {run.changes.length === 1 ? "change" : "changes"}
                    </button>
                    <button
                      className="button secondary"
                      onClick={() => setRun({ ...run, declined: true })}
                    >
                      Decline
                    </button>
                  </div>
                )}
                {run.declined && (
                  <p role="status">Declined. Nothing was saved.</p>
                )}
              </li>
              {run.saved && (
                <li>
                  <h2>Save</h2>
                  <ul className="assistant-calls">
                    {run.saved.map(({ call, revision }) => (
                      <li key={revision}>
                        <code>
                          {call.tool} {String(call.input.id)}
                        </code>
                        <span>revision {revision}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              )}
              {run.checks && (
                <li>
                  <h2>Check</h2>
                  <p>
                    {run.checks.filter(({ matches }) => matches).length} of{" "}
                    {run.checks.length} saved records match what was approved.
                  </p>
                  <ul className="assistant-changes">
                    {run.checks.map(({ change, matches }) => (
                      <li key={`${change.tool}-${change.input.id}`}>
                        {matches ? (
                          <Check size={14} aria-label="Matches" />
                        ) : (
                          <X size={14} aria-label="Does not match" />
                        )}{" "}
                        {change.summary}
                      </li>
                    ))}
                  </ul>
                </li>
              )}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
