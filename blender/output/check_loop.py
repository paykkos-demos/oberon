#!/usr/bin/env python3
"""Compute the MAD for EVERY adjacent frame pair, including the wrap-around
'loop step' (frame 720 -> frame 1), and report where the loop step falls in
the distribution. If the loop step is unremarkable, the content is periodic.
"""
import subprocess, numpy as np

FF = "./node_modules/ffmpeg-static/ffmpeg"
W, H = 256, 192

# Load all 720 frames in one ffmpeg pass (image2 demuxer -> raw rgb24).
cmd = [FF, "-hide_banner", "-loglevel", "error",
       "-i", "assets/frames/frame_%05d.png",
       "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
p = subprocess.run(cmd, capture_output=True)
if p.returncode != 0:
    raise RuntimeError(p.stderr.decode())

data = np.frombuffer(p.stdout, dtype=np.uint8)
n = len(data) // (W * H * 3)
frames = data.reshape(n, H, W, 3).astype(np.float64)
print(f"loaded {n} frames")

# MAD between every adjacent pair (i, i+1) for i in 0..n-2, plus the wrap step.
interior = np.array([np.abs(frames[i] - frames[i + 1]).mean() for i in range(n - 1)])
loop = np.abs(frames[n - 1] - frames[0]).mean()  # frame 720 -> frame 1

print(f"\ninterior steps (n={len(interior)}):")
print(f"  min={interior.min():.3f}  p25={np.percentile(interior,25):.3f}  "
      f"median={np.median(interior):.3f}  p75={np.percentile(interior,75):.3f}  "
      f"max={interior.max():.3f}")
print(f"  mean={interior.mean():.3f}  std={interior.std():.3f}")
print(f"\nLOOP step (frame {n} -> frame 1): MAD = {loop:.3f}")
pct = (interior < loop).mean() * 100
print(f"  loop step is at the {pct:.0f}th percentile of interior steps")
print(f"  z-score vs interior: {(loop - interior.mean()) / interior.std():+.2f}")

# Also: is the loop step distinguishable from the LARGEST interior steps?
big = np.sort(interior)[-10:]
print(f"\n10 largest interior steps: {np.array2string(big, precision=3)}")
