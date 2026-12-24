import { Client } from "@modelcontextprotocol/sdk/client/index.js";

/** Connect an MCP client and return a plain function that calls tools. */
export async function connect(transport, name = "showcase-example") {
  const client = new Client({ name, version: "1.0.0" });
  await client.connect(transport);
  return {
    close: () => client.close(),
    async callTool(tool, input = {}) {
      const { isError, structuredContent, content } = await client.callTool({
        name: tool,
        arguments: input,
      });
      if (isError) {
        const details = structuredContent ?? { error: content[0].text };
        throw Object.assign(new Error(details.error), details);
      }
      return structuredContent;
    },
  };
}
