"""Free painterly art-direction starter for local Blender 4.2+ (EEVEE Next).

UI: in a saved working copy, select editable meshes, enter Object Mode, and
Run Script in Blender's Text Editor. Does not save the file. Enable optional
effects in UI with `apply_look(objects, ink=True, glow=True, fog=0.012, twos=True)`.

CLI: blender -b scene.blend --python-exit-code 1 \
     --python pipeline/blender_arcane_shader.py -- --output scene-painterly.blend
CLI opens only the named new output path; add repeated --object Character
flags to override saved selection, or use --ink --glow --fog 0.012 --twos.
"""
import argparse
import math
from pathlib import Path
import sys

import bpy

TAG = "Lityfied painterly pass"
TEAL = (0.005, 0.76, 0.87, 1)
GOLD = (1.0, 0.40, 0.065, 1)


def node(tree, kind, label, xy):
    n = tree.nodes.new(kind)
    n.label = f"{TAG}: {label}"
    n.location = xy
    return n


def link(tree, src, out, dst, inp):
    tree.links.new(src.outputs[out], dst.inputs[inp])


def material_for(source):
    """Copy source; composite its existing lighting rather than replacing textures."""
    if source is not None and source.get(TAG):
        return source
    mat = source.copy() if source is not None else bpy.data.materials.new("Lityfied base")
    mat.name = (source.name if source is not None else "Lityfied base") + " | Painterly"
    mat.use_nodes = True
    tree = mat.node_tree
    out = next((n for n in tree.nodes if n.type == 'OUTPUT_MATERIAL' and
                n.is_active_output and n.target in {'ALL', 'EEVEE'}), None)
    if out is None:
        out = node(tree, 'ShaderNodeOutputMaterial', "Surface output", (1140, 240))
        out.target = 'EEVEE'
        out.is_active_output = True
    else:
        # Keep the original topology for programs that do not support Shader to RGB.
        old = out
        out = node(tree, 'ShaderNodeOutputMaterial', "EEVEE surface only", (1140, 240))
        out.target = 'EEVEE'
        out.is_active_output = True
        for name in ('Volume', 'Displacement', 'Thickness'):
            if name in old.inputs and name in out.inputs and old.inputs[name].is_linked:
                tree.links.new(old.inputs[name].links[0].from_socket, out.inputs[name])
        if old.inputs['Surface'].is_linked:
            tree.links.new(old.inputs['Surface'].links[0].from_socket, out.inputs['Surface'])
    if not out.inputs['Surface'].is_linked:
        base = node(tree, 'ShaderNodeBsdfPrincipled', "Base material", (-970, 240))
        base.inputs["Base Color"].default_value = mat.diffuse_color
        base.inputs["Roughness"].default_value = 0.62
        link(tree, base, 'BSDF', out, 'Surface')
    lit = out.inputs['Surface'].links[0].from_socket
    # Add paint grain in the normal chain only if the surface is a direct
    # Principled shader. Mixed/transparent materials retain their exact BSDFs.
    tex = node(tree, 'ShaderNodeTexCoord', "Object-space grain, no shimmer", (-1310, -240))
    scale = node(tree, 'ShaderNodeVectorMath', "Directional bristle stretch", (-1120, -240))
    scale.operation = 'MULTIPLY'
    scale.inputs[1].default_value = (1.2, 4.8, 22.0)
    link(tree, tex, 'Generated', scale, 0)
    paint = node(tree, 'ShaderNodeTexNoise', "Bristle pigment", (-930, -240))
    paint.inputs['Scale'].default_value = 8.0
    paint.inputs['Detail'].default_value = 2.7
    paint.inputs['Roughness'].default_value = 0.54
    link(tree, scale, 'Vector', paint, 'Vector')
    if lit.node.type == 'BSDF_PRINCIPLED':
        nrm = lit.node.inputs['Normal']
        bump = node(tree, 'ShaderNodeBump', "Subtle raised paint", (-680, -200))
        bump.inputs['Strength'].default_value = 0.16
        bump.inputs['Distance'].default_value = 0.018
        if nrm.is_linked:
            tree.links.new(nrm.links[0].from_socket, bump.inputs['Normal'])
        link(tree, paint, 'Fac', bump, 'Height')
        tree.links.new(bump.outputs['Normal'], nrm)
    rgb = node(tree, 'ShaderNodeShaderToRGB', "EEVEE lighting and source textures", (-430, 230))
    tree.links.new(lit, rgb.inputs['Shader'])
    val = node(tree, 'ShaderNodeRGBToBW', "Value grouping", (-225, 205))
    link(tree, rgb, 'Color', val, 'Color')
    ramp = node(tree, 'ShaderNodeValToRGB', "Painted light planes", (-40, 200))
    ramp.color_ramp.interpolation = 'EASE'
    for j, (x, color) in enumerate((
        (0.04, (0.46, 0.49, 0.53, 1)), (0.29, (0.65, 0.67, 0.72, 1)),
        (0.47, (0.82, 0.80, 0.79, 1)), (0.69, (1, 0.95, 0.86, 1)),
    )):
        e = ramp.color_ramp.elements[j] if j < 2 else ramp.color_ramp.elements.new(x)
        e.position, e.color = x, color
    link(tree, val, 'Val', ramp, 'Fac')
    grade = node(tree, 'ShaderNodeMixRGB', "Keep color texture through the tonal grade", (190, 290))
    grade.blend_type = 'MULTIPLY'
    grade.inputs[0].default_value = 0.86
    link(tree, rgb, 'Color', grade, 1)
    link(tree, ramp, 'Color', grade, 2)
    grain = node(tree, 'ShaderNodeMixRGB', "Pigment, not a screen-space filter", (380, 270))
    grain.blend_type = 'MULTIPLY'
    grain.inputs[0].default_value = 0.085
    link(tree, grade, 0, grain, 1)
    link(tree, paint, 'Fac', grain, 2)
    # Camera-space normal chooses image-left or image-right hue; Fresnel masks
    # the edge, so no two-tone band crosses the center of the face.
    geo = node(tree, 'ShaderNodeNewGeometry', "Surface normals", (-970, -660))
    orient = node(tree, 'ShaderNodeVectorTransform', "Opposing on-screen rims", (-760, -660))
    orient.vector_type = 'NORMAL'
    orient.convert_from, orient.convert_to = 'WORLD', 'CAMERA'
    link(tree, geo, 'Normal', orient, 'Vector')
    separate = node(tree, 'ShaderNodeSeparateXYZ', "View-left and view-right", (-550, -660))
    link(tree, orient, 'Vector', separate, 'Vector')
    remap = node(tree, 'ShaderNodeMapRange', "Left/right split", (-350, -660))
    remap.inputs['From Min'].default_value = -0.60
    remap.inputs['From Max'].default_value = 0.60
    link(tree, separate, 'X', remap, 'Value')
    rim = node(tree, 'ShaderNodeMixRGB', "Teal / gold, editable", (-150, -660))
    rim.inputs[1].default_value, rim.inputs[2].default_value = TEAL, GOLD
    link(tree, remap, 'Result', rim, 0)
    fresnel = node(tree, 'ShaderNodeFresnel', "Narrow edge falloff", (-360, -370))
    fresnel.inputs["IOR"].default_value = 1.18
    weight = node(tree, 'ShaderNodeMath', "Rim is an accent", (-100, -360))
    weight.operation = 'MULTIPLY'
    weight.inputs[1].default_value = 0.28
    link(tree, fresnel, 'Fac', weight, 0)
    acc = node(tree, 'ShaderNodeMixRGB', "Add rim to painted base", (590, 230))
    acc.blend_type = 'ADD'
    link(tree, weight, 0, acc, 0)
    link(tree, grain, 0, acc, 1)
    link(tree, rim, 0, acc, 2)
    emission = node(tree, 'ShaderNodeEmission', "Return the already-lit surface", (800, 230))
    link(tree, acc, 0, emission, 'Color')
    # Respect transparency embedded in the source surface (e.g. hair cards).
    empty = node(tree, 'ShaderNodeBsdfTransparent', "Original surface transparency", (800, 0))
    mix = node(tree, 'ShaderNodeMixShader', "Keep original alpha", (990, 220))
    link(tree, rgb, 'Alpha', mix, 0)
    link(tree, empty, 'BSDF', mix, 1)
    link(tree, emission, 'Emission', mix, 2)
    link(tree, mix, 0, out, 'Surface')
    mat[TAG] = True
    return mat


def add_ink(obj):
    """Optional closed-manifold inverted hull, placed after deformers."""
    if any(m.name.startswith(TAG) for m in obj.modifiers):
        return
    edges = {}
    for poly in obj.data.polygons:
        for e in poly.edge_keys:
            edges[e] = edges.get(e, 0) + 1
    if not edges or any(uses != 2 for uses in edges.values()):
        print(f"Lityfied: ink skipped for '{obj.name}' (not a closed mesh).")
        return
    if min(obj.scale) <= 0 or max(obj.scale)-min(obj.scale) > 1e-4:
        print(f"Lityfied: ink skipped for '{obj.name}' (requires uniform positive scale).")
        return
    ink = bpy.data.materials.get("Lityfied | Ink shell") or bpy.data.materials.new("Lityfied | Ink shell")
    ink.use_nodes = True
    ink.use_backface_culling = True
    if hasattr(ink, 'use_backface_culling_shadow'):
        ink.use_backface_culling_shadow = True
    t = ink.node_tree
    out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
    em = next((n for n in t.nodes if n.type == 'EMISSION'), None)
    if em is None:
        em = node(t, 'ShaderNodeEmission', "Near-black ink", (-240, 0))
    em.inputs['Color'].default_value = (0.008, 0.010, 0.017, 1)
    link(t, em, 'Emission', out, 'Surface')
    # Non-destructive post-deformer shell. The original branch retains its
    # exact normals; only the expanded duplicate gets flipped and inked.
    hull = obj.modifiers.new(TAG + " | Ink hull", 'NODES')
    tree = bpy.data.node_groups.new("Lityfied | Inverted ink hull", 'GeometryNodeTree')
    hull.node_group = tree
    tree.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    tree.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    src = node(tree, 'NodeGroupInput', "Keep the original surface", (-660, 180))
    normal = node(tree, 'GeometryNodeInputNormal', "Outward normal", (-680, -180))
    scale = node(tree, 'ShaderNodeVectorMath', "Ink width", (-475, -150))
    scale.operation = 'SCALE'
    scale.inputs['Scale'].default_value = min(max(max(obj.dimensions) / max(obj.scale) * 0.0025, 0.0001), 0.04)
    link(tree, normal, 'Normal', scale, 'Vector')
    push = node(tree, 'GeometryNodeSetPosition', "Expand a duplicate", (-240, 20))
    link(tree, src, 'Geometry', push, 'Geometry')
    link(tree, scale, 'Vector', push, 'Offset')
    flip = node(tree, 'GeometryNodeFlipFaces', "Draw the back side only", (0, 0))
    link(tree, push, 'Geometry', flip, 'Mesh')
    coat = node(tree, 'GeometryNodeSetMaterial', "Ink material", (240, 0))
    coat.inputs['Material'].default_value = ink
    link(tree, flip, 'Mesh', coat, 'Geometry')
    join = node(tree, 'GeometryNodeJoinGeometry', "Original and inverted shell", (450, 170))
    link(tree, src, 'Geometry', join, 'Geometry')
    link(tree, coat, 'Geometry', join, 'Geometry')
    dst = node(tree, 'NodeGroupOutput', "Final evaluated mesh", (650, 165))
    link(tree, join, 'Geometry', dst, 'Geometry')
    obj[TAG + " ink"] = True


def add_glare(scene):
    scene.use_nodes = True
    tree = scene.node_tree
    if any(n.label == f"{TAG}: restrained halation" for n in tree.nodes):
        return
    outputs = [n for n in tree.nodes if n.type == 'COMPOSITE']
    if len(outputs) > 1 and tree.nodes.active not in outputs:
        print("Lityfied: choose a Composite output node before adding glare (multiple outputs).")
        return
    comp = tree.nodes.active if tree.nodes.active in outputs else next(iter(outputs), None)
    if comp is None:
        comp = node(tree, 'CompositorNodeComposite', 'Composite', (550, 100))
    if comp.inputs['Image'].is_linked:
        src = comp.inputs['Image'].links[0].from_socket
    else:
        src = node(tree, 'CompositorNodeRLayers', 'Render layers', (0, 100)).outputs['Image']
    effect = node(tree, 'CompositorNodeGlare', 'restrained halation', (315, 100))
    effect.glare_type = 'FOG_GLOW'
    effect.quality = 'HIGH'
    if 'Threshold' in effect.inputs:
        effect.inputs['Threshold'].default_value = 2.5
    else:
        effect.threshold = 2.5
    if 'Strength' in effect.inputs:
        effect.inputs['Strength'].default_value = 0.23
    tree.links.new(src, effect.inputs['Image'])
    link(tree, effect, 'Image', comp, 'Image')


def add_fog(scene, objects, density):
    existing = scene.objects.get("Lityfied | Atmosphere")
    if existing:
        for n in existing.data.materials[0].node_tree.nodes:
            if n.type == 'PRINCIPLED_VOLUME':
                n.inputs['Density'].default_value = density
        return
    from mathutils import Vector
    points = [o.matrix_world @ Vector(corner) for o in objects for corner in o.bound_box]
    lo = Vector(tuple(min(p[i] for p in points) for i in range(3)))
    hi = Vector(tuple(max(p[i] for p in points) for i in range(3)))
    pad = max(0.5, (hi - lo).length * 0.3)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(lo + hi) / 2)
    fog = bpy.context.object
    fog.name = "Lityfied | Atmosphere"
    fog.dimensions = (hi - lo) + Vector((pad, pad, pad))
    fog.display_type = 'WIRE'
    fog.hide_select = True
    fog[TAG + ' fog'] = True
    material = bpy.data.materials.new("Lityfied | Volume")
    material.use_nodes = True
    t = material.node_tree
    t.nodes.clear()
    out = node(t, 'ShaderNodeOutputMaterial', "Fog volume", (250, 40))
    vol = node(t, 'ShaderNodeVolumePrincipled', "Editable density", (-20, 40))
    vol.inputs["Density"].default_value = density
    vol.inputs['Color'].default_value = (0.57, 0.69, 0.72, 1)
    vol.inputs['Anisotropy'].default_value = 0.18
    link(t, vol, 'Volume', out, 'Volume')
    fog.data.materials.append(material)
    fog.select_set(False)
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def apply_look(objects, *, ink=False, glow=False, fog=0.0, twos=False):
    if bpy.app.version < (4, 2, 0):
        raise RuntimeError("Blender 4.2 or newer is required (EEVEE Next).")
    scene = bpy.context.scene
    if bpy.context.mode != 'OBJECT':
        raise RuntimeError("Return to Object Mode before running this script.")
    if not math.isfinite(fog) or not 0 <= fog <= 0.15:
        raise ValueError('Fog must be between 0 and 0.15.')
    objects = [o for o in objects if o.type == 'MESH' and o.library is None and not o.get(TAG + " fog")]
    if not objects:
        raise RuntimeError("Select at least one local mesh (not a linked library object).")
    scene.render.engine = 'BLENDER_EEVEE_NEXT'
    scene.render.fps, scene.render.fps_base = 24, 1.0
    if twos:
        scene.frame_step = 2
    mats = {}
    for obj in objects:
        if obj.data.users > 1 or obj.data.library:
            obj.data = obj.data.copy()
        if not obj.material_slots:
            obj.data.materials.append(material_for(None))
        for slot in obj.material_slots:
            original = slot.material
            if original is not None and original.name.startswith("Lityfied | Ink shell"):
                continue
            key = original.as_pointer() if original is not None else None
            if key not in mats:
                mats[key] = material_for(original)
            slot.material = mats[key]
        if ink:
            add_ink(obj)
    if fog:
        add_fog(scene, objects, fog)
    if glow:
        add_glare(scene)
    print(f"Lityfied: updated {len(objects)} local mesh(es); working at 24 fps.")
    if twos:
        print("On twos: Blender renders alternate frame numbers; for FFmpeg use a sorted concat at 12 fps, then export 24 fps with fps=24. Do not read gapped names with %04d.")
    return objects


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, help="New .blend file; required in background mode.")
    parser.add_argument('--object', action='append', dest='names')
    parser.add_argument('--magenta', action='store_true', help="Use a magenta right rim instead of gold.")
    parser.add_argument('--ink', action='store_true')
    parser.add_argument('--glow', action='store_true')
    parser.add_argument('--fog', type=float, default=0)
    parser.add_argument('--twos', action='store_true')
    args = parser.parse_args(argv)
    if bpy.app.background and not args.output:
        parser.error('--output is required in background mode')
    output = args.output.resolve() if args.output else None
    if output and (output.suffix.lower() != '.blend' or output.exists()):
        parser.error('output must be a new .blend file and must not already exist')
    if output and not output.parent.is_dir():
        parser.error('output directory does not exist')
    if args.names:
        missing = [name for name in args.names if name not in bpy.context.view_layer.objects]
        if missing:
            parser.error(f'object(s) not in the active view layer: {", ".join(missing)}')
        selection = [bpy.context.view_layer.objects[name] for name in args.names]
    else:
        selection = bpy.context.selected_objects
    if args.magenta:
        global GOLD
        GOLD = (1.0, 0.018, 0.29, 1)
    apply_look(selection, ink=args.ink, glow=args.glow, fog=args.fog, twos=args.twos)
    if output:
        bpy.ops.wm.save_as_mainfile(filepath=str(output), copy=True)


if __name__ == '__main__':
    main()
