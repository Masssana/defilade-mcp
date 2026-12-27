import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StdioClientTransport} from "@modelcontextprotocol/sdk/client/stdio.js";
import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,writeFile,utimes,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";

test("stdio inspection and stale data", async t=>{
  const dir=await mkdtemp(join(tmpdir(),"defilade-"));
  const file=join(dir,"defilade-mcp.json");
  const client=new Client({name:"test",version:"1"});
  t.after(async()=>{await client.close(); await rm(dir,{recursive:true});});
  await client.connect(new StdioClientTransport({command:process.execPath,args:["server.js"],env:{DEFILADE_DATA:dir}}));
  const call=(name,args={})=>client.callTool({name,arguments:args});
  assert.equal((await client.listTools()).tools.length,12);
  assert.equal((await call("ping")).content[0].text,'{"ok":true}');
  assert.ok((await call("game_status")).isError);
  const node={path:"/root",type:"Window",children:0};
  await writeFile(file,JSON.stringify({schema:1,nodes:[node],fps:60,paused:false,truncated:false}));
  assert.deepEqual(JSON.parse((await call("inspect_node",{path:"/root"})).content[0].text),node);
  assert.equal(JSON.parse((await call("get_scene_tree")).content[0].text).nodes.length,1);
  assert.equal(JSON.parse((await call("game_status")).content[0].text).fps,60);
  await utimes(file,1,1);
  assert.ok((await call("game_status")).isError);
});
