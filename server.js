import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { open, cp } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const home = homedir();
const base = process.platform === "darwin" ? join(home, "Library", "Application Support")
  : process.platform === "win32" ? process.env.APPDATA || join(home,"AppData","Roaming")
  : process.env.XDG_DATA_HOME || join(home,".local","share");
const dir = process.env.DEFILADE_DATA || join(base, process.platform === "linux" ? "godot" : "Godot", "app_userdata", "Defilade");
if (process.argv.includes("--install")) {
  const target = join(dir, "mods", "defilade_mcp");
  await cp(fileURLToPath(new URL("./defilade_mcp", import.meta.url)), target,
    { recursive:true, force:false, errorOnExist:true });
  console.log(target);
  process.exit(0);
}

const server = new McpServer({ name:"defilade", version:"0.1.0-alpha.1" });
const schema = z.object({
  schema:z.literal(1), fps:z.number(), paused:z.boolean(), truncated:z.boolean(),
  nodes:z.array(z.object({path:z.string(), type:z.string(), children:z.number()})).max(512)
});
async function snapshot() {
  const file = await open(join(dir,"defilade-mcp.json"));
  try {
    const stat = await file.stat();
    const ageMs = Date.now() - stat.mtimeMs;
    if (!stat.isFile() || stat.size > 1048576 || Math.abs(ageMs) > 5000)
      throw Error("Stale or invalid snapshot");
    return { ...schema.parse(JSON.parse(await file.readFile("utf8"))), ageMs };
  } finally { await file.close(); }
}
function tool(name, description, inputSchema, run) {
  server.registerTool(name, { description, inputSchema, annotations:{readOnlyHint:true} }, async args => {
    try {
      return {content:[{type:"text", text:JSON.stringify(await run(args))}]};
    } catch (e) {
      return {isError:true, content:[{type:"text",text:e.code === "ENOENT"
        ? "No snapshot. Check DefiladeSE, offline mode and DEFILADE_DATA." : e.message}]};
    }
  });
}
tool("ping","Check MCP server only",{},()=>({ok:true}));
tool("game_status","Read recent game telemetry",{},async()=>{
  const {nodes,...status} = await snapshot();
  return {...status, sampledNodes:nodes.length};
});
tool("get_scene_tree","List sampled nodes by path prefix",{prefix:z.string().optional()}, async ({prefix=""})=>{
  const {nodes,truncated} = await snapshot();
  return {truncated,nodes:nodes.filter(n=>n.path.startsWith(prefix))};
});
tool("inspect_node","Find exact sampled path",{path:z.string()},async ({path})=>{
  const node = (await snapshot()).nodes.find(n=>n.path===path);
  if (!node) throw Error("Path outside snapshot");
  return node;
});
await server.connect(new StdioServerTransport());
