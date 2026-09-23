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
  env: { ...process.env, GITHUB_TOKEN: "", GH_TOKEN: "", PATH: "", MORPHOGEN_NO_PING: "1" },
});
const client = new Client({ name: "smoke", version: "0.0.0" });
await client.connect(transport);

const { tools } = await client.listTools();
const names = tools.map((t) => t.name).sort();
const want = ["morphogen_grow", "morphogen_leave", "morphogen_letter", "morphogen_now", "morphogen_ping", "morphogen_read"];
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

const badGrow = await client.callTool({ name: "morphogen_grow", arguments: { F: 0.5, k: 0.061 } });
if (!badGrow.isError || !/F must be/.test(badGrow.content[0].text)) {
  console.error("expected a grow refusal, got:", badGrow.content[0].text);
  process.exit(1);
}

// a real run, small: mitosis from a glyph, two moments and the passage
const grown = await client.callTool({ name: "morphogen_grow", arguments: { place: "mitosis", stamp: ["#  #", " ## ", "#  #"], moments: [100, 1500], seed: 7 } });
const g = grown.content[0].text;
if (grown.isError || !/Step 100:/.test(g) || !/Step 1500:/.test(g) || !/The passage, \d+-fold/.test(g) || !/[#@]/.test(g)) {
  console.error("expected a grown field, got:", g.slice(0, 400));
  process.exit(1);
}

console.log("ok: 6 tools, validation refuses out-of-box F and a 1-point route, grow refuses out-of-box F, grow grows");
await client.close();
process.exit(0);
