extends Node

var bridge_api
var elapsed := 0.0
const TARGET := "user://defilade-mcp.json"

func _mod_init(api) -> void:
	bridge_api = api
	DirAccess.make_dir_recursive_absolute(BOX)
	process_mode = Node.PROCESS_MODE_ALWAYS

func _process(delta: float) -> void:
	if bridge_api != null and not bridge_api.is_online_mp():
		_poll()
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
	var cursor := 0
	while cursor < queue.size():
		var node: Node = queue[cursor]
		cursor += 1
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

const BOX := "user://defilade-mcp/"
var poll_time := 0
var session := Crypto.new().generate_random_bytes(12).hex_encode()

func _poll() -> void:
	if Time.get_ticks_msec() < poll_time:
		return
	poll_time = Time.get_ticks_msec() + 100
	for name in DirAccess.get_files_at(BOX):
		if not name.ends_with(".req") or name.length() != 36:
			continue
		var id := name.left(32)
		if not id.is_valid_hex_number(false):
			continue
		var raw := FileAccess.get_file_as_string(BOX + name)
		if DirAccess.remove_absolute(BOX + name) != OK:
			continue
		var request = JSON.parse_string(raw)
		if not request is Dictionary or abs(Time.get_unix_time_from_system() - request.get("time",0)) > 12:
			continue
		var result := _run(request)
		var out := BOX + id + ".json"
		var f := FileAccess.open(out + ".tmp", FileAccess.WRITE)
		if f:
			f.store_string(JSON.stringify(result))
			f.close()
			DirAccess.rename_absolute(out + ".tmp", out)
		return

func _describe(node: Node, values: bool) -> Dictionary:
	var props := []
	for p in node.get_property_list():
		if p.usage & (PROPERTY_USAGE_CATEGORY | PROPERTY_USAGE_GROUP | PROPERTY_USAGE_SUBGROUP):
			continue
		var item := {"name":p.name,"type":type_string(p.type)}
		if values and p.type in [TYPE_BOOL,TYPE_INT,TYPE_FLOAT,TYPE_STRING,TYPE_VECTOR2,TYPE_VECTOR3,TYPE_COLOR,TYPE_STRING_NAME,TYPE_NODE_PATH]:
			item.value = str(node.get(p.name)).left(512)
		props.append(item)
	return {"properties":props,"methods":node.get_method_list(),"signals":node.get_signal_list()}

func _run(r: Dictionary) -> Dictionary:
	var root := get_tree().root
	var op = r.get("op")
	if op == "session":
		return {"session":session}
	if op == "reload":
		root.get_node("DefiladeSE").call_deferred("reload_all_mods")
		return {"session":session}
	if op == "screen":
		var img := root.get_texture().get_image()
		if img == null or img.is_empty():
			return {"error":"No rendered frame"}
		if img.get_width() > 1440:
			img.resize(1440, int(1440.0 * img.get_height() / img.get_width()))
		return {"png":Marshalls.raw_to_base64(img.save_png_to_buffer())}
	if op in ["properties","methods","inspect"]:
		var n := root.get_node_or_null(NodePath(r.path))
		if n == null:
			return {"error":"Unknown scene path"}
		if op == "inspect":
			return {"path":str(n.get_path()),"type":n.get_class(),"children":n.get_child_count()}
		var entries = _describe(n, op == "properties")[op]
		var matches := []
		for entry in entries:
			if r.query.is_empty() or r.query.to_lower() in str(entry.name).to_lower():
				matches.append(entry)
		return {"total":matches.size(),"items":matches.slice(int(r.offset),int(r.offset+r.limit))}
	if op not in ["search","dump"]:
		return {"error":"Unknown operation"}
	var queue := [root]
	var nodes := []
	var types := {}
	var count := 0
	var i := 0
	while i < queue.size():
		var n: Node = queue[i]
		i += 1
		queue.append_array(n.get_children(true))
		var path := str(n.get_path())
		var kind := n.get_class()
		if op == "dump":
			var script = n.get_script()
			if script is Script:
				kind += ":" + str(script.get_instance_id())
			if not types.has(kind):
				types[kind] = _describe(n,false)
				types[kind].script = script.resource_path if script is Script else ""
			nodes.append([path,kind])
		elif r.query.is_empty() or r.query.to_lower() in (path+" "+kind).to_lower():
			if count >= r.offset and nodes.size() < r.limit:
				nodes.append({"path":path,"type":kind})
			count += 1
	if op == "search":
		return {"total":count,"items":nodes}
	var target := BOX+"api.json"
	var file := FileAccess.open(target,FileAccess.WRITE)
	if not file:
		return {"error":"Cannot write API"}
	file.store_string(JSON.stringify({"nodes":nodes,"types":types,"singletons":Array(Engine.get_singleton_list())}))
	file.close()
	return {"file":ProjectSettings.globalize_path(target),"nodes":nodes.size(),"types":types.size()}
