import bpy
import math
from mathutils import Vector
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ASSETS = ROOT / "site" / "assets"
ASSETS.mkdir(parents=True, exist_ok=True)

# A clearly labelled visual adaptation of OHO's CC BY-SA 4.0 scow plan.
# It is a portfolio demo, not a fabrication model.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for data in bpy.data.materials:
    bpy.data.materials.remove(data)

scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1440
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False
scene.view_settings.view_transform = "AgX"
scene.render.image_settings.color_mode = "RGBA"

boat_collection = bpy.data.collections.new("Scow Demo | model")
scene.collection.children.link(boat_collection)

def move_to_boat(obj):
    for collection in list(obj.users_collection):
        collection.objects.unlink(obj)
    boat_collection.objects.link(obj)
    return obj

def material(name, color, metallic=0.0, roughness=0.45):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    bsdf = next((node for node in m.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
    if bsdf is None:
        bsdf = m.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
    output = next((node for node in m.node_tree.nodes if node.type == "OUTPUT_MATERIAL"), None)
    if output is None:
        output = m.node_tree.nodes.new("ShaderNodeOutputMaterial")
    if not output.inputs["Surface"].is_linked:
        m.node_tree.links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return m

HULL = material("Deep Atlantic | hull", (0.055, 0.19, 0.29), 0.28, 0.27)
INNER = material("Warm grey | interior", (0.36, 0.42, 0.42), 0.08, 0.48)
WOOD = material("Oiled ash | seats", (0.52, 0.31, 0.14), 0.0, 0.48)
WOOD_LIGHT = material("Ash | locker lid", (0.68, 0.47, 0.25), 0.0, 0.4)
METAL = material("Brushed aluminium", (0.48, 0.58, 0.62), 0.72, 0.24)
BLACK = material("Rubber and dark fittings", (0.018, 0.026, 0.033), 0.0, 0.4)
GLASS = material("Smoked windscreen", (0.08, 0.25, 0.31), 0.25, 0.16)
CANOPY = material("Canvas | burnt orange", (0.92, 0.27, 0.065), 0.0, 0.7)
TIRE = material("Trailer tyres", (0.012, 0.016, 0.02), 0.0, 0.62)

def parent_to(obj, parent):
    obj.parent = parent
    obj.matrix_parent_inverse = parent.matrix_world.inverted()
    return obj

def group(name):
    obj = bpy.data.objects.new(name, None)
    boat_collection.objects.link(obj)
    obj.empty_display_type = "PLAIN_AXES"
    obj.empty_display_size = 0.08
    return obj

def box(name, loc, size, mat, parent=None, bevel=0.015):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    move_to_boat(obj)
    if mat:
        obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Soft manufactured edges", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.profile = 0.5
        normal = obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
        normal.keep_sharp = True
    if parent:
        parent_to(obj, parent)
    return obj

def cylinder(name, loc, radius, depth, mat, parent=None, rotation=(0, 0, 0), vertices=20):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    move_to_boat(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        parent_to(obj, parent)
    return obj

def rod(name, a, b, radius, mat, parent=None):
    start, end = Vector(a), Vector(b)
    direction = end - start
    obj = cylinder(name, (start + end) / 2, radius, direction.length, mat, parent)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(direction.normalized())
    return obj

def mesh_obj(name, vertices, faces, mat, parent=None):
    mesh = bpy.data.meshes.new(name + " mesh")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    boat_collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    if parent:
        parent_to(obj, parent)
    return obj

def hinged_panel(name, hinge, span_x, span_y, thickness, mat, parent=None):
    x0, x1 = -span_x / 2, span_x / 2
    y0, y1 = 0, span_y
    z0, z1 = 0, thickness
    verts = [
        (x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0),
        (x0,y0,z1),(x1,y0,z1),(x1,y1,z1),(x0,y1,z1),
    ]
    faces = [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    obj = mesh_obj(name, verts, faces, mat, parent)
    obj.location = hinge
    bevel = obj.modifiers.new("Soft lid edge", "BEVEL")
    bevel.width = 0.008
    bevel.segments = 2
    return obj

# Main hull: flat-bottom, squared-off scow geometry, dimensioned for a 3.2 m demo.
stations = [
    (-1.52, 0.43, 0.64, 0.70),
    (-1.18, 0.56, 0.70, 0.72),
    (-0.55, 0.59, 0.72, 0.73),
    ( 0.35, 0.59, 0.72, 0.73),
    ( 1.08, 0.54, 0.68, 0.72),
    ( 1.48, 0.38, 0.57, 0.69),
]
verts = []
for y, bottom, top, ztop in stations:
    verts.extend([(-bottom,y,0.28),(bottom,y,0.28),(-top,y,ztop),(top,y,ztop)])
faces = []
for i in range(len(stations)-1):
    a, b = 4*i, 4*(i+1)
    faces.extend([
        (a,b,b+1,a+1),
        (a,a+2,b+2,b),
        (a+1,b+1,b+3,a+3),
    ])
faces.extend([
    (0,1,3,2),
    (4*(len(stations)-1),4*(len(stations)-1)+2,4*(len(stations)-1)+3,4*(len(stations)-1)+1),
])
hull = mesh_obj("HULL | flat bottom scow", verts, faces, HULL)
for poly in hull.data.polygons:
    poly.use_smooth = False
hull["source"] = "Adapted from OHO Flat Bottom Boat Scow-Type, CC BY-SA 4.0"
hull["model_note"] = "Simplified visual demo; not for fabrication"

# Flat sole, gunwales and three transverse seats reflect the open plan's part list.
box("Interior floor", (0, -0.02, 0.37), (1.16, 2.74, 0.06), INNER, bevel=0.012)
for side in (-1, 1):
    box("Gunwale rail", (side*0.68, -0.02, 0.735), (0.08, 2.82, 0.075), WOOD, bevel=0.02)
    box("Inside rub strip", (side*0.585, -0.02, 0.57), (0.045, 2.60, 0.075), METAL, bevel=0.012)

for i, y in enumerate((-0.92, 0.02, 0.92), start=1):
    box("Bench seat " + str(i), (0, y, 0.80), (1.20, 0.18, 0.065), WOOD, bevel=0.025)
    for x in (-0.48, 0.48):
        box("Bench support", (x, y, 0.60), (0.07, 0.13, 0.39), WOOD, bevel=0.01)

# Demo addition: a small working bow locker with a visible, hinged lid.
box("Bow locker body", (0, 1.20, 0.61), (0.84, 0.42, 0.34), INNER, bevel=0.025)
box("Bow locker rim", (0, 1.18, 0.80), (0.91, 0.51, 0.05), METAL, bevel=0.012)
hatch = hinged_panel("HATCH_Bow locker lid", (0, 0.925, 0.825), 0.78, 0.48, 0.035, WOOD_LIGHT)
hatch["opens"] = True
for x in (-0.22, 0.22):
    box("Bow locker hinge", (x, 0.93, 0.84), (0.08, 0.04, 0.025), METAL, bevel=0.005)

# Demo console is optional. Its door pivots at the left edge.
console = group("OPT_console")
box("OPT_console__base", (0, -0.12, 0.88), (0.50, 0.43, 0.58), INNER, console, bevel=0.04)
box("OPT_console__dashboard", (0, 0.10, 1.17), (0.48, 0.10, 0.16), BLACK, console, bevel=0.02)
box("OPT_console__screen", (0, 0.155, 1.19), (0.19, 0.018, 0.10), GLASS, console, bevel=0.008)
rod("OPT_console__steering column", (0, 0.16, 1.16), (0, 0.22, 1.34), 0.025, METAL, console)
wheel = cylinder("OPT_console__steering wheel", (0, 0.23, 1.35), 0.15, 0.018, BLACK, console, rotation=(math.pi/2,0,0))
door = hinged_panel("HATCH_Console door", (-0.22, -0.344, 0.75), 0.43, 0.31, 0.025, WOOD_LIGHT, console)
door["opens"] = True
for x in (-0.12, 0.12):
    box("OPT_console__foot", (x, -0.12, 0.55), (0.045,0.05,0.20), METAL, console, bevel=0.006)

# Optional outboard motor, with a separate propeller mesh for the start animation.
engine = group("OPT_engine")
box("OPT_engine__cowling", (0, -1.66, 0.78), (0.42, 0.42, 0.53), BLACK, engine, bevel=0.11)
box("OPT_engine__brand stripe", (0, -1.875, 0.84), (0.25, 0.018, 0.06), CANOPY, engine, bevel=0.012)
box("OPT_engine__shaft", (0, -1.65, 0.39), (0.16, 0.18, 0.40), METAL, engine, bevel=0.03)
box("OPT_engine__clamp", (0, -1.47, 0.63), (0.44, 0.16, 0.11), BLACK, engine, bevel=0.02)
prop_vertices = []
prop_faces = []
for blade in range(3):
    angle = blade * 2*math.pi/3
    points = [(0,0,0),(0.06,0,0.02),(0.10,0,0.26),(0.02,0,0.28)]
    start = len(prop_vertices)
    for x,y,z in points:
        prop_vertices.append((x*math.cos(angle)-z*math.sin(angle), y, x*math.sin(angle)+z*math.cos(angle)))
    prop_faces.append((start,start+1,start+2,start+3))
prop = mesh_obj("OPT_engine__propeller", prop_vertices, prop_faces, METAL, engine)
prop.location = (0, -1.77, 0.16)
cylinder("OPT_engine__propeller hub", (0,-1.77,0.16), 0.065, 0.10, METAL, engine, rotation=(math.pi/2,0,0), vertices=16)

# Optional rowing kit.
oars = group("OPT_oars")
for side in (-1, 1):
    x = side*0.52
    rod("OPT_oars__shaft", (x,-0.95,0.83), (x,1.30,0.83), 0.018, WOOD_LIGHT, oars)
    box("OPT_oars__blade", (x,1.34,0.83), (0.10,0.30,0.025), WOOD_LIGHT, oars, bevel=0.025)
    cylinder("OPT_oars__rowlock", (x,-0.12,0.84), 0.045, 0.04, METAL, oars, vertices=12)

# Optional bimini: four poles and a segmented canvas roof.
bimini = group("OPT_bimini")
for x in (-0.56, 0.56):
    for y in (-0.68, 0.55):
        rod("OPT_bimini__upright", (x,y,0.78), (x*0.94,y*0.95,1.62), 0.022, METAL, bimini)
rod("OPT_bimini__front bow", (-0.53,0.52,1.60), (0.53,0.52,1.60), 0.022, METAL, bimini)
rod("OPT_bimini__rear bow", (-0.53,-0.64,1.60), (0.53,-0.64,1.60), 0.022, METAL, bimini)
box("OPT_bimini__fabric", (0, -0.06, 1.62), (1.10,1.20,0.035), CANOPY, bimini, bevel=0.03)

# Optional lightweight trailer.
trailer = group("OPT_trailer")
box("OPT_trailer__spine", (0,-0.08,0.10), (0.14,2.50,0.13), METAL, trailer, bevel=0.025)
for x in (-0.58,0.58):
    rod("OPT_trailer__axle", (-0.72,-0.58,0.18), (0.72,-0.58,0.18), 0.045, METAL, trailer)
    wheel = cylinder("OPT_trailer__wheel", (x,-0.58,0.18), 0.27, 0.14, TIRE, trailer, rotation=(0,math.pi/2,0), vertices=32)
    cylinder("OPT_trailer__hub", (x+(-0.085 if x<0 else 0.085),-0.58,0.18), 0.10, 0.03, METAL, trailer, rotation=(0,math.pi/2,0), vertices=24)
for y in (0.55, -0.95):
    for x in (-0.46, 0.46):
        rod("OPT_trailer__support", (x,y,0.18), (x*0.9,y,0.55), 0.035, METAL, trailer)
rod("OPT_trailer__drawbar left", (-0.06,-1.12,0.13), (-0.44,-1.58,0.13), 0.045, METAL, trailer)
rod("OPT_trailer__drawbar right", (0.06,-1.12,0.13), (0.44,-1.58,0.13), 0.045, METAL, trailer)
cylinder("OPT_trailer__coupler", (0,-1.60,0.13), 0.08, 0.18, METAL, trailer, rotation=(math.pi/2,0,0), vertices=20)

# Camera, lights and a dark studio floor are saved in the .blend but excluded from the GLB.
world = bpy.data.worlds.new("Navy studio")
scene.world = world
world.use_nodes = True
background = next((node for node in world.node_tree.nodes if node.type == "BACKGROUND"), None)
if background is None:
    background = world.node_tree.nodes.new("ShaderNodeBackground")
world_output = next((node for node in world.node_tree.nodes if node.type == "OUTPUT_WORLD"), None)
if world_output is None:
    world_output = world.node_tree.nodes.new("ShaderNodeOutputWorld")
if not world_output.inputs["Surface"].is_linked:
    world.node_tree.links.new(background.outputs["Background"], world_output.inputs["Surface"])
background.inputs[0].default_value = (0.012, 0.024, 0.045, 1)
background.inputs[1].default_value = 0.45
floor_mat = material("Studio floor", (0.018,0.034,0.052), 0.12, 0.52)
box("Studio ground", (0,0,-0.08), (200,200,0.08), floor_mat, bevel=0)

def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z","Y").to_euler()

bpy.ops.object.camera_add(location=(4.8,-5.7,4.0))
camera = bpy.context.object
camera.name = "Studio camera"
aim(camera, (0,0,0.72))
camera.data.lens = 48
scene.camera = camera

def area_light(name, loc, energy, size, color):
    bpy.ops.object.light_add(type="AREA", location=loc)
    light = bpy.context.object
    light.name = name
    light.data.energy = energy
    light.data.shape = "DISK"
    light.data.size = size
    light.data.color = color
    aim(light, (0,0,0.55))

area_light("Key | softbox", (2.5,-1.0,5.5), 850, 4.0, (0.74,0.86,1.0))
area_light("Fill | longbox", (-3.5,-0.4,2.8), 650, 3.4, (0.24,0.57,1.0))
area_light("Rim | warm", (0.3,4.0,4.0), 980, 3.0, (1.0,0.48,0.20))

# Render the base configuration. The optional objects are restored before GLB export.
hidden_options = []
for obj in boat_collection.objects:
    if obj.name.startswith("OPT_"):
        obj.hide_render = True
        hidden_options.append(obj)
scene.render.filepath = str(ASSETS / "scow-preview.png")
scene.camera.data.dof.use_dof = False
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "scow-demo.blend"))
bpy.ops.render.render(write_still=True)

# Export only model objects. Render-only camera, lights and studio floor stay in the blend.
for obj in hidden_options:
    obj.hide_render = False
for obj in bpy.context.selected_objects:
    obj.select_set(False)
for obj in boat_collection.objects:
    if obj.name != "Studio ground":
        obj.select_set(True)
bpy.context.view_layer.objects.active = hull
bpy.ops.export_scene.gltf(
    filepath=str(ASSETS / "scow-demo.glb"),
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_animations=False,
)
print("SCOW_DEMO_CREATED", ROOT / "scow-demo.blend", ASSETS / "scow-demo.glb")
