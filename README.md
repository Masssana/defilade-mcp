# Defilade MCP

Unofficial read-only alpha for local offline mod development. Requires Node.js 22+ and [DefiladeSE API v4](https://github.com/P3LAYModding/DefiladeSE). Game integration is experimental. CI tests the server against synthetic data only.

## Setup

1. Launch Defilade once, quit and install the compatible extender following its platform guide. Back up original files first.
2. Run `npm ci --ignore-scripts` then `npm test` in this checkout.
3. Run `node server.js --install` once. This copies only our mod into the Godot user directory. To update, move the old mods/defilade_mcp folder outside mods first.
4. Launch offline and check Defilade MCP in F9. Register the server in your agent and restart the session.

Set DEFILADE_DATA for both installation and client if needed. Point it to the directory containing mods and logs. Defaults under Godot/app_userdata/Defilade use macOS Library/Application Support or Windows %APPDATA%. Linux uses lowercase godot under XDG_DATA_HOME or ~/.local/share. For Proton use the actual Windows profile inside the Steam prefix. Linux game and loader compatibility unverified.

### Codex config.toml
```toml
[mcp_servers.defilade]
command = "node"
args = ["/absolute/path/server.js"]
```

### Claude Desktop, Cursor and similar stdio clients
```json
{"mcpServers":{"defilade":{"command":"node","args":["/absolute/path/server.js"]}}}
```
Use absolute paths (Windows example C:/projects/defilade-mcp/server.js). Use the full Node executable path if GUI apps cannot find it.

## Smoke test

Ask the agent to call ping (server only), game_status, get_scene_tree with prefix /root, then inspect_node with an exact returned path. Change scenes and check again. After quitting, game_status should fail within five seconds.

The GDScript mod publishes user://defilade-mcp.json approximately every simulated second. The server validates schema 1 and rejects files older than five seconds. Sampling covers up to 512 nodes breadth first in the local process. Slow simulation can cause timeouts. No battle worker synchronization, game control, log access or automatic reload yet. Treat scene strings as untrusted data. Agents may send tool output to their providers. Disable the mod before multiplayer.

## Git Flow
Branch feature/* from develop, merge back via review. Cut release/* for stabilization, merge into main, tag vX.Y.Z and merge back into develop. Branch hotfix/* from main and merge into both. Keep game files and local snapshots out of Git.
