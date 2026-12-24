import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  ToolError,
  callTool,
  toolDefinitions,
} from "../src/workspace-tools.ts";

/** An MCP server for one shared workspace. Several clients can each have their own server. */
export function createServer(workspace) {
  const server = new McpServer({
    name: "personal-brain-showcase",
    title: "AI Workflow Platform | Showcase",
    description: "Synthetic portfolio demonstration of AI Workflow Platform.",
    version: "2.0.0",
  });
  for (const [name, definition] of Object.entries(toolDefinitions)) {
    server.registerTool(
      name,
      {
        description: definition.description,
        inputSchema: definition.schema,
        annotations: {
          readOnlyHint: definition.read,
          destructiveHint: definition.destructive ?? false,
          idempotentHint: true,
          openWorldHint: false,
        },
      },
      (input) => {
        try {
          const result = callTool(workspace, name, input);
          return {
            content: [{ type: "text", text: JSON.stringify(result) }],
            structuredContent: result,
          };
        } catch (error) {
          const known = error instanceof ToolError;
          const result = {
            error: known ? error.message : "The change was not saved",
            status: known ? error.status : 500,
            revision: workspace.revision,
            ...(known && error.status === 409
              ? {
                  retry:
                    "Read the workspace again, review the change, then send it with a new request_id. Reuse a request_id only to repeat an identical call.",
                }
              : {}),
          };
          return {
            isError: true,
            content: [{ type: "text", text: JSON.stringify(result) }],
            structuredContent: result,
          };
        }
      },
    );
  }
  return server;
}
