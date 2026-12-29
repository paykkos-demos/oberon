import os
import bpy

scene = bpy.context.scene
for name in ("Uranus", "UranusRings"):
    bpy.data.objects[name].hide_render = True

camera = scene.camera.data
camera.type = "ORTHO"
camera.ortho_scale = 2.02
bpy.data.objects["Sun"].data.energy = 9

scene.frame_set(1)
scene.view_settings.exposure = 0.9
render = scene.render
render.film_transparent = True
render.use_compositing = False
render.use_motion_blur = False
render.resolution_x = render.resolution_y = 720
render.image_settings.media_type = "IMAGE"
render.image_settings.file_format = "PNG"
render.image_settings.color_mode = "RGBA"
render.filepath = os.path.join(os.path.dirname(os.path.abspath(__file__)), "moon.png")
bpy.ops.render.render(write_still=True)
