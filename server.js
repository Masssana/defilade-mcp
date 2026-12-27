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

const server = new McpServer({ name:"defilade", version:"0.2.0" });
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
  server.registerTool(name, { description, inputSchema, annotations:{readOnlyHint:!["reload_mods","dump_api"].includes(name)} }, async args => {
    try {
      const result = await run(args); return {content:[result.png ? {type:"image",mimeType:"image/png",data:result.png} : {type:"text",text:JSON.stringify(result)}]};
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
tool("inspect_node","Inspect a scene path, falling back to the live tree",{path:z.string()},async ({path})=>{
  const node = (await snapshot()).nodes.find(n=>n.path===path);
  if (!node) return rpc("inspect",{path});
  return node;
});

import { randomUUID } from "node:crypto";
import { readFile, writeFile, rename, rm } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

async function rpc(op, args={}) {
  await snapshot();
  const base = join(dir,"defilade-mcp",randomUUID().replaceAll("-",""));
  try {
    await writeFile(base+".tmp",JSON.stringify({...args,op,time:Date.now()/1000}),{flag:"wx"});
    await rename(base+".tmp",base+".req");
    const deadline = Date.now()+20000;
    while(Date.now()<deadline) {
      await sleep(80);
      let raw;
      try { raw=await readFile(base+".json","utf8"); }
      catch(e) { if(e.code==="ENOENT") continue; throw e; }
      const result=JSON.parse(raw);
      if(result.error) throw Error(result.error);
      return result;
    }
    throw Error("Bridge timeout. Check offline mode and mod version.");
  } finally {
    for(const ext of [".req",".tmp",".json"]) await rm(base+ext,{force:true});
  }
}
const page={query:z.string().max(256).default(""),offset:z.number().int().min(0).max(1e7).default(0),limit:z.number().int().min(1).max(100).default(30)};
const target={...page,path:z.string().regex(/^\/root(?:\/[^:]+)?$/)};
tool("search_nodes","Search all live paths and classes",page,a=>rpc("search",a));
tool("get_properties","List property types and short scalar values",target,a=>rpc("properties",a));
tool("get_methods","Read method signatures",target,a=>rpc("methods",a));
tool("dump_api","Overwrite local api.json with live scene API",{},()=>rpc("dump"));
tool("game_screenshot","Capture current viewport as PNG",{},()=>rpc("screen"));
tool("reload_mods","Reload ALL installed mods including this bridge",{confirm:z.literal(true)},async()=>{
  const before=await rpc("reload");
  await sleep(1300);
  const after=await rpc("session");
  if(!after.session || before.session===after.session) throw Error("Reload not confirmed");
  return {reloaded:true};
});
async function logs({lines},errors) {
  const f=await open(join(dir,"logs","godot.log"));
  try {
    const {size}=await f.stat();
    const buf=Buffer.alloc(Math.min(size,262144));
    await f.read(buf,0,buf.length,size-buf.length);
    return buf.toString().split(/\r?\n/).filter(s=>s && (!errors || /error|exception|failed/i.test(s))).slice(-lines);
  } finally { await f.close(); }
}
const rows={lines:z.number().int().min(1).max(200).default(30)};
tool("get_logs","Tail local Godot log",rows,a=>logs(a,false));
tool("get_errors","Find recent error lines",rows,a=>logs(a,true));
await server.connect(new StdioServerTransport());
