import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StdioClientTransport} from "@modelcontextprotocol/sdk/client/stdio.js";
const c=new Client({name:"live",version:"1"});
await c.connect(new StdioClientTransport({command:process.execPath,args:["server.js"]}));
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
async function call(name,args={}) {
  const result=await c.callTool({name,arguments:args});
  assert.ok(!result.isError,result.content[0].text);
  const block=result.content[0];
  return block.type==="image" ? Buffer.from(block.data,"base64") : JSON.parse(block.text);
}
try {
  assert.ok((await call("ping")).ok);
  assert.ok((await call("game_status")).sampledNodes);
  assert.ok((await call("get_scene_tree")).nodes.length);
  const {total}=await call("search_nodes");
  const page=await call("search_nodes",{offset:Math.min(512,total-1)});
  const {path}=page.items[0];
  assert.equal((await call("inspect_node",{path})).path,path);
  assert.ok((await call("search_nodes",{query:"DefiladeSE"})).total);
  for(const name of ["get_methods","get_properties"]) {
    const data=await call(name,{path:"/root/Main"});
    assert.ok(data.items.length);
    console.log(name,data.total);
  }
  assert.equal((await call("game_screenshot")).subarray(1,4).toString(),"PNG");
  const dump=await call("dump_api");
  const api=JSON.parse(await readFile(dump.file,"utf8"));
  assert.equal(api.nodes.length,dump.nodes);
  assert.equal(Object.keys(api.types).length,dump.types);
  console.log({total,nodes:dump.nodes,types:dump.types});
  assert.ok((await call("reload_mods",{confirm:true})).reloaded);
  assert.ok((await call("get_logs")).length);
  console.log("Recent errors",await call("get_errors"));
} finally { await c.close(); }
