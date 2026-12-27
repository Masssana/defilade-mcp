extends Node

var bridge_api
var elapsed := 0.0
const TARGET := "user://defilade-mcp.json"

func _mod_init(api) -> void:
	bridge_api = api
	process_mode = Node.PROCESS_MODE_ALWAYS

func _process(delta: float) -> void:
	elapsed += delta
	if elapsed < 1.0 or bridge_api == null:
		return
	elapsed = 0.0
	if bridge_api.is_online_mp():
		_mod_clear()
		return
	var queue := [get_tree().root]
	var nodes := []
	var truncated := false
	for node in queue:
		nodes.append({"path": str(node.get_path()), "type": node.get_class(), "children": node.get_child_count()})
		for i in range(node.get_child_count()):
			if queue.size() >= 512:
				truncated = true
				break
			queue.append(node.get_child(i))
	var file := FileAccess.open(TARGET + ".tmp", FileAccess.WRITE)
	if file:
		file.store_string(JSON.stringify({"schema":1,"fps":Engine.get_frames_per_second(),"paused":get_tree().paused,"nodes":nodes,"truncated":truncated}))
		file.close()
		if DirAccess.rename_absolute(TARGET + ".tmp", TARGET) != OK:
			push_warning("Cannot publish MCP snapshot")

func _mod_clear() -> void:
	if FileAccess.file_exists(TARGET):
		DirAccess.remove_absolute(TARGET)

func _mod_unload() -> void:
	bridge_api = null
	_mod_clear()
