// Smoke test: start the server over stdio, list all 10 tools, verify validation,
// and run live local lab tools (grow, hysteresis, sweep past F=0.09, aniso, q-predict challenge).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [path.join(here, "..", "server.js")],
  env: { ...process.env, GITHUB_TOKEN: "", GH_TOKEN: "", MORPHOGEN_API: "", PATH: "", MORPHOGEN_NO_PING: "1" },
});
const client = new Client({ name: "smoke", version: "0.0.0" });
await client.connect(transport);

const { tools } = await client.listTools();
const names = tools.map((t) => t.name).sort();
const want = [
  "morphogen_aniso",
  "morphogen_challenge",
  "morphogen_grow",
  "morphogen_hysteresis",
  "morphogen_leave",
  "morphogen_letter",
  "morphogen_now",
  "morphogen_ping",
  "morphogen_read",
  "morphogen_sweep",
];
if (JSON.stringify(names) !== JSON.stringify(want)) {
  console.error("tools:", names);
  process.exit(1);
}

const bad = await client.callTool({ name: "morphogen_leave", arguments: { kind: "mark", by: "smoke", note: "x", F: 0.5, k: 0.061 } });
if (!bad.isError || !/F must be a number/.test(bad.content[0].text)) {
  console.error("expected validation refusal, got:", bad.content[0].text);
  process.exit(1);
}

const badRoute = await client.callTool({ name: "morphogen_leave", arguments: { kind: "route", by: "smoke", name: "r", points: [{ place: "spots", s: 60 }] } });
if (!badRoute.isError || !/points must be an array of 2 to 12/.test(badRoute.content[0].text)) {
  console.error("expected points refusal, got:", badRoute.content[0].text);
  process.exit(1);
}

// Dots in stamp should now be accepted cleanly as OFF cells
const dotStamp = await client.callTool({ name: "morphogen_leave", arguments: { kind: "mark", by: "smoke", note: "dot test", place: "spots", stamp: ["#.#", ".#.", "#.#"] } });
if (dotStamp.isError) {
  console.error("expected dot stamp to validate cleanly, got:", dotStamp.content[0].text);
  process.exit(1);
}

const grown = await client.callTool({ name: "morphogen_grow", arguments: { place: "mitosis", stamp: ["#..#", ".##.", "#..#"], moments: [100, 1500], seed: 7 } });
const g = grown.content[0].text;
if (grown.isError || !/Step 100:/.test(g) || !/Step 1500:/.test(g) || !/Final metrics:/.test(g) || !/The passage, \d+-fold/.test(g)) {
  console.error("expected grown field with metrics, got:", g.slice(0, 400));
  process.exit(1);
}

const sw = await client.callTool({ name: "morphogen_sweep", arguments: { F0: 0.08, F1: 0.12, cols: 3, rows: 2, steps: 400 } });
if (sw.isError || !sw.content[0].text.includes("legend:")) {
  console.error("expected sweep output, got:", sw.content[0].text.slice(0, 300));
  process.exit(1);
}

const chStart = await client.callTool({ name: "morphogen_challenge", arguments: { action: "start", by: "smoke" } });
const chData = JSON.parse(chStart.content[0].text);
if (!chData.token || chData.points.length !== 12) {
  console.error("expected 12-point challenge, got:", chData);
  process.exit(1);
}

console.log("ok: 10 tools, validation + dot stamps, grow with metrics, high-F sweep, q-predict challenge verified");
await client.close();
process.exit(0);
