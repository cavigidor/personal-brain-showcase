import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { parseISO } from "date-fns";
import { createDemoData } from "../src/demo-data.ts";
import { validDate } from "../src/validation.ts";
import { createWorkspace } from "../src/workspace-tools.ts";
import { createServer } from "./create-server.mjs";

// The sample data starts from today. DEMO_DATE fixes it, so an example prints the same dates every time.
const { DEMO_DATE } = process.env;
if (DEMO_DATE && !validDate(DEMO_DATE))
  throw new Error("DEMO_DATE must be a YYYY-MM-DD date");
const now = DEMO_DATE ? parseISO(DEMO_DATE) : new Date();

await createServer(createWorkspace(createDemoData(now))).connect(
  new StdioServerTransport(),
);
