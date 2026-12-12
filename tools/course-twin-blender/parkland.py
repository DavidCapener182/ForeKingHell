"""Build original oak and fescue meshes for the Course Twin renderer.
Run from the repo root with Blender --background --factory-startup --python parkland.py.
"""
import bpy
import math
import random
import pathlib
import numpy as np
from mathutils import Vector

out = pathlib.Path.cwd() / 'public/course-twins/common/blender-v1'
scenes = pathlib.Path.cwd() / 'tools/course-twin-blender/scenes'
scenes.mkdir(exist_ok=True)
if not bpy.app.background:
    raise RuntimeError("Run this generator in a separate background Blender process")

bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, colour):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*colour, 1)
    bsdf.inputs['Roughness'].default_value = .94
    return mat


def leaf_spray():
    # Layer hundreds of individual leaves. The same small atlas is used in both LODs.
    rng = random.Random(716)
    pixels = np.zeros((256, 256, 4), dtype=np.float32)
    for _ in range(65):
        angle = rng.random() * math.tau
        radius = rng.random() ** .6 * 105
        x, y = 128 + radius*math.cos(angle), 128 + radius*math.sin(angle)
        for _ in range(32):
            cx, cy = int(rng.gauss(x, 12)), int(rng.gauss(y, 11))
            if not (8 < cx < 248 and 8 < cy < 248):
                continue
            a = rng.random()*math.tau
            v, u = np.ogrid[-8:8, -8:8]
            long = u*math.cos(a) + v*math.sin(a)
            short = u*math.sin(a) - v*math.cos(a)
            mask = (long/7)**2+(short/3.4)**2 < 1
            shade = rng.uniform(.45, 1.3)*(.52+cy/300)
            pixels[cy-8:cy+8, cx-8:cx+8][mask] = [.145*shade, .241*shade, .046*shade, 1]
    image = bpy.data.images.new("Oak spray", width=256, height=256, alpha=True)
    image.pixels.foreach_set(pixels.ravel())
    image.filepath_raw = str(scenes/'oak-spray.png')
    image.file_format = 'PNG'
    image.save()
    image.pack()
    mat = material("Oak foliage", (1, 1, 1))
    if hasattr(mat, 'blend_method'):
        mat.blend_method = 'CLIP'
    nodes = mat.node_tree.nodes
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    for key, dest in [('Color','Base Color'), ('Alpha','Alpha')]:
        mat.node_tree.links.new(tex.outputs[key], nodes.get("Principled BSDF").inputs[dest])
    return mat


def mesh(name, verts, faces, mat, textured=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mat)
    if textured:
        uv = data.uv_layers.new()
        for i, loop in enumerate(uv.data):
            loop.uv = ((0,0), (1,0), (1,1), (0,1))[i%4]
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.select_set(True)
    return obj


def oak(near):
    rng = random.Random(363)
    wood, faces, cards, quads = [], [], [], []

    def branch(start, end, r1, r2):
        axis = (end-start).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        base = len(wood)
        n = 7 if near else 4
        for point, radius in [(start, r1), (end, r2)]:
            for k in range(n):
                a = math.tau*k/n
                wood.append(point + radius*(math.cos(a)*u+math.sin(a)*v))
        for k in range(n):
            i, j = base+k, base+(k+1)%n
            faces.append((i, j, j+n, i+n))

    trunk = Vector((0,0,.28))
    branch(Vector((0,0,-.035)), trunk, .042, .024)
    branch(trunk, Vector((.02,0,.82)), .025, .007)
    for k in range(21):
        a = k*2.4
        arm = Vector((math.cos(a), math.sin(a), 0))
        h = .4+.48*k/20
        extent = .32*math.sqrt(max(.02,1-((h-.53)/.36)**2))
        fork = arm*extent*.48 + Vector((0,0,h-.14))
        branch(Vector((0,0,max(.2,h-.28))), fork, .017, .01)
        crown = arm*extent+Vector((0,0,h))
        branch(fork, crown, .01, .003)
        for j in range(15 if near else 7):
            angle = j*2.4+a
            tilt = rng.uniform(-1.45, 1.45)
            size = rng.uniform(.088,.16) * (1 if near else 1.22)
            u = Vector((math.cos(angle), math.sin(angle),0))*size
            v = Vector((-math.sin(angle)*math.sin(tilt),math.cos(angle)*math.sin(tilt),math.cos(tilt)))*size
            centre = crown + Vector([rng.uniform(-.07,.07) for _ in range(3)])
            quads.append(tuple(range(len(cards),len(cards)+4)))
            cards.extend([centre-u-v,centre+u-v,centre+u+v,centre-u+v])
    mesh("Forked trunk", wood, faces, bark)
    mesh("Oak crown", cards, quads, leaves, True)


def fescue(near):
    rng = random.Random(726)
    verts, faces = [], []
    for i in range(48 if near else 20):
        a = rng.random()*math.tau
        r = rng.random()**.5*1.36
        root = Vector((r*math.cos(a),r*math.sin(a),-.08))
        w = .038 if near else .065
        side = Vector((-math.sin(a)*w, math.cos(a)*w,0))
        lean = Vector((rng.uniform(-.2,.4),rng.uniform(-.26,.26),rng.uniform(.35,1)))
        mid = root+Vector((lean.x*.25,lean.y*.25,lean.z*.65))
        b = len(verts)
        verts.extend([root-side,root+side,mid+side*.55,mid-side*.55,root+lean])
        faces.extend([(b,b+1,b+2,b+3),(b+3,b+2,b+4)])
    mesh("Meadow fescue", verts, faces, straw)


leaves = leaf_spray()
bark = material("Oak bark", (.095,.054,.029))
straw = material("Grass", (.225,.282,.071))
for i, (asset, builder) in enumerate([('park_oak',oak), ('fescue',fescue)]):
    for near in (True, False):
        bpy.ops.object.select_all(action='DESELECT')
        builder(near)
        suffix = 'near' if near else 'mid'
        bpy.ops.export_scene.gltf(filepath=str(out/f'{asset}-{suffix}.glb'),export_format='GLB',use_selection=True)
        for obj in bpy.context.selected_objects:
            obj.location.x = i*3 + (0 if near else 1.5)
bpy.ops.wm.save_as_mainfile(filepath=str(scenes/'parkland.blend'))
