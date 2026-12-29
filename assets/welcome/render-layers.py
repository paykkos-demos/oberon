import os
import bpy

FOLDER = os.path.dirname(os.path.abspath(__file__))
scene = bpy.context.scene
render = scene.render
camera = scene.camera

render.use_compositing = False
render.use_motion_blur = False
render.image_settings.media_type = "IMAGE"
render.image_settings.file_format = "PNG"
scene.frame_set(1)


def show_only(*names):
    for item in bpy.data.objects:
        if item.type == "MESH":
            item.hide_render = item.name not in names


def save(name, width, height, transparent):
    render.resolution_x, render.resolution_y = width, height
    render.film_transparent = transparent
    render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    render.filepath = os.path.join(FOLDER, name)
    bpy.ops.render.render(write_still=True)


show_only()
lens = camera.data.lens
camera.data.lens = 9
scene.view_settings.exposure = 1.2
save("stars.png", 640, 480, False)

camera.data.lens = lens
show_only("Uranus", "UranusRings")
scene.view_settings.exposure = 0.8
for constraint in camera.constraints:
    constraint.target = bpy.data.objects["Uranus"]
camera.data.type = "ORTHO"
camera.data.ortho_scale = 144
camera.data.clip_end = 5000
save("uranus.png", 640, 640, True)
