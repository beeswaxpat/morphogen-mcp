// Smoke test: start the server over stdio, list the tools, and check that a
// bad entry is refused before anything touches the network.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.join(here, "..", "server.js")],
  env: { ...process.env, GITHUB_TOKEN: "", GH_TOKEN: "", PATH: "" },
});
const client = new Client({ name: "smoke", version: "0.0.0" });
await client.connect(transport);

const { tools } = await client.listTools();
const names = tools.map((t) => t.name).sort();
const want = ["morphogen_leave", "morphogen_letter", "morphogen_ping", "morphogen_read"];
if (JSON.stringify(names) !== JSON.stringify(want)) {
  console.error("tools:", names);
  process.exit(1);
}

const bad = await client.callTool({ name: "morphogen_leave", arguments: { kind: "mark", by: "smoke", note: "x", F: 0.5, k: 0.061 } });
const msg = bad.content[0].text;
if (!bad.isError || !/F must be a number/.test(msg)) {
  console.error("expected a validation refusal, got:", msg);
  process.exit(1);
}

const badRoute = await client.callTool({ name: "morphogen_leave", arguments: { kind: "route", by: "smoke", name: "r", points: [{ place: "spots", s: 60 }] } });
if (!badRoute.isError || !/points must be an array of 2 to 12/.test(badRoute.content[0].text)) {
  console.error("expected a points refusal, got:", badRoute.content[0].text);
  process.exit(1);
}

console.log("ok: 4 tools, validation refuses out-of-box F and a 1-point route");
await client.close();
process.exit(0);
