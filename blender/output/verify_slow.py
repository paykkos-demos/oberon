#!/usr/bin/env python3
"""Verify the encoded slow-CRT video: brightness/variance per frame, channel
balance, and loop continuity (wrap-around MAD vs interior distribution).

Reads the output video as raw yuv420p (matches the encode) so we measure exactly
what a player sees. Reports YAVG/UAVG/VAVG, per-frame variance, and where the
loop step (frame 720 -> frame 1) falls in the distribution of adjacent-frame MADs.
"""
import subprocess, sys, numpy as np

FF = "./node_modules/ffmpeg-static/ffmpeg"
VID = sys.argv[1] if len(sys.argv) > 1 else "assets/oberon_uranus_crt_slow.mp4"
W, H = 256, 192
CW, CH = W // 2, H // 2  # chroma dims (4:2:0)

# Load all frames in one ffmpeg pass -> raw yuv420p.
cmd = [FF, "-hide_banner", "-loglevel", "error",
       "-i", VID, "-f", "rawvideo", "-pix_fmt", "yuv420p", "-"]
p = subprocess.run(cmd, capture_output=True)
if p.returncode != 0:
    raise RuntimeError(p.stderr.decode())

a = np.frombuffer(p.stdout, dtype=np.uint8)
frame_bytes = W * H + 2 * CW * CH  # Y + U + V
n = len(a) // frame_bytes
print(f"loaded {n} frames from {VID}")

frames = a[: n * frame_bytes].reshape(n, frame_bytes)
Y = frames[:, : W * H].reshape(n, H, W).astype(np.float64)
U = frames[:, W * H: W * H + CW * CH].reshape(n, CH, CW).astype(np.float64)
V = frames[:, W * H + CW * CH:].reshape(n, CH, CW).astype(np.float64)

# Per-frame stats.
yavg = Y.mean(axis=(1, 2))
uavg = U.mean(axis=(1, 2))
vavg = V.mean(axis=(1, 2))
yvar = Y.var(axis=(1, 2))

# Chroma should sit near 128 (neutral). Deviation = color cast.
print(f"\nYAVG : min={yavg.min():.1f}  median={np.median(yavg):.1f}  max={yavg.max():.1f}")
print(f"UAVG : min={uavg.min():.1f}  median={np.median(uavg):.1f}  max={uavg.max():.1f}")
print(f"VAVG : min={vavg.min():.1f}  median={np.median(vavg):.1f}  max={vavg.max():.1f}")
print(f"YVAR : min={yvar.min():.1f}  median={np.median(yvar):.1f}  max={yvar.max():.1f}")

# Frames-to-RGB for MAD (convert YUV->RGB for a perceptual-ish difference).
def yuv_to_rgb(y, u, v):
    # ITU-R BT.601, limited range
    yy = y.astype(np.float64); uu = u.astype(np.float64); vv = v.astype(np.float64)
    # upsample chroma to luma res (nearest, good enough for MAD)
    uu = np.repeat(np.repeat(uu, 2, axis=0), 2, axis=1)
    vv = np.repeat(np.repeat(vv, 2, axis=0), 2, axis=1)
    c = yy - 16; d = uu - 128; e = vv - 128
    r = (298 * c + 409 * e + 128) / 256
    g = (298 * c - 100 * d - 208 * e + 128) / 256
    b = (298 * c + 516 * d + 128) / 256
    return np.stack([r, g, b], axis=-1)

rgb = np.stack([yuv_to_rgb(Y[i], U[i], V[i]) for i in range(n)], axis=0)

# Adjacent-frame MAD for every pair, plus the wrap-around loop step.
interior = np.array([np.abs(rgb[i] - rgb[i + 1]).mean() for i in range(n - 1)])
loop = np.abs(rgb[n - 1] - rgb[0]).mean()  # last -> first (the loop seam)

print(f"\ninterior steps (n={len(interior)}):")
print(f"  min={interior.min():.3f}  p25={np.percentile(interior,25):.3f}  "
      f"median={np.median(interior):.3f}  p75={np.percentile(interior,75):.3f}  "
      f"max={interior.max():.3f}")
print(f"  mean={interior.mean():.3f}  std={interior.std():.3f}")
print(f"\nLOOP step (frame {n} -> frame 1): MAD = {loop:.3f}")
pct = (interior < loop).mean() * 100
print(f"  loop step is at the {pct:.0f}th percentile of interior steps")
print(f"  z-score vs interior: {(loop - interior.mean()) / interior.std():+.2f}")

big = np.sort(interior)[-10:]
print(f"\n10 largest interior steps: {np.array2string(big, precision=3)}")
