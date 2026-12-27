# Defilade MCP

Connect Codex, Claude Desktop, Cursor or another local MCP client to Defilade. Inspect a running game, capture screenshots and reload mods. Unofficial, offline use only.

## Install

1. Install Node.js 22+ and Git. Run Defilade once, then close it.
2. Back up the game and install [DefiladeSE](https://github.com/P3LAYModding/DefiladeSE/releases) for your platform.
3. Run these commands in a terminal.

```sh
git clone https://github.com/Masssana/defilade-mcp.git
cd defilade-mcp
npm ci --ignore-scripts
node server.js --install
```

The installer copies the bridge into Godot's user folder. For upgrades move the old mods/defilade_mcp folder outside mods first. For custom paths set DEFILADE_DATA to the folder containing mods and logs in both the terminal and MCP client.

## Connect

For Codex, replace the path with the absolute path to your copy.

```sh
codex mcp add defilade -- node "/absolute/path/defilade-mcp/server.js"
```

For clients using mcpServers, add this to their MCP settings.

```json
{"mcpServers":{"defilade":{"command":"node","args":["C:/projects/defilade-mcp/server.js"]}}}
```

Restart your agent, launch the game offline and check F9. Try asking:

- Check game_status and search_nodes for Main.
- Show the properties and methods of /root/Main and capture a screenshot.
- Reload all mods and check for errors.

## Tools

- ping checks the server. game_status and get_scene_tree read a snapshot of up to 512 nodes.
- search_nodes scans the full local tree. Use query, offset and limit to page results. inspect_node takes an exact path.
- get_properties returns types and short scalar values. get_methods lists signatures.
- dump_api overwrites defilade-mcp/api.json in game user data. It indexes live nodes, singletons and reflected members per class/script. Unloaded scenes and other processes are outside its scope. Large dumps can pause a frame.
- game_screenshot returns a PNG. get_logs and get_errors read the last 256 KiB of godot.log.
- reload_mods requires confirm=true and executes all installed mods again. Only install trusted code. Check logs for individual failures.

The server uses stdio and local JSON files. Logs, scene data and images may reach your agent provider. Review before sharing.

Tested on macOS with Defilade 0.1.277 and DefiladeSE 1.3.0. Windows and Linux have server CI only. Proton requires a compatible loader and DEFILADE_DATA pointing inside the prefix.

Run npm test for synthetic tests. Run node live.js from the repo in the offline main menu to exercise all tools, overwrite the dump and reload all mods.
