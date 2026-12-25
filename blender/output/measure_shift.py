#!/usr/bin/env python3
"""Measure vertical displacement of luma vs chroma planes under a geq roll.

Feeds a source image through ffmpeg with a candidate roll expression, reads the
raw yuv420p output, and cross-correlates the vertical profiles of each plane
against the un-rolled source to recover the actual pixel displacement.
"""
import subprocess, sys, numpy as np

FF = "./node_modules/ffmpeg-static/ffmpeg"
W, H = 256, 192          # luma dims
CW, CH = W // 2, H // 2  # chroma dims (4:2:0)


def run_vf(src, vf):
    """Run ffmpeg with a video filter on a single source, return raw yuv420p bytes."""
    cmd = [FF, "-hide_banner", "-loglevel", "error",
           "-i", src, "-vf", vf,
           "-f", "rawvideo", "-pix_fmt", "yuv420p", "-"]
    p = subprocess.run(cmd, capture_output=True)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.decode())
    return p.stdout


def read_frame(raw):
    """Parse raw yuv420p into Y (H,W) and U,V (CH,CW) as float arrays."""
    a = np.frombuffer(raw, dtype=np.uint8)
    y = a[: W * H].reshape(H, W).astype(np.float64)
    u = a[W * H: W * H + CW * CH].reshape(CH, CW).astype(np.float64)
    v = a[W * H + CW * CH:].reshape(CH, CW).astype(np.float64)
    return y, u, v


def vertical_profile(plane):
    """Mean across columns -> 1-D vertical profile (length = plane rows)."""
    return plane.mean(axis=1)


def best_shift(ref, mov, search=40):
    """Find integer row shift s minimizing ||ref - roll(mov, s)||; positive s
    means the content moved UP by s rows (sampling at Y+s)."""
    best_s, best_err = 0, None
    n = len(ref)
    for s in range(-search, search + 1):
        # compare ref[i] with mov[i+s] (i.e. shift mov up by s)
        lo, hi = max(0, -s), min(n, n - s)
        if hi <= lo:
            continue
        a = ref[lo:hi]
        b = mov[lo + s: hi + s]
        err = np.abs(a - b).mean()
        if best_err is None or err < best_err:
            best_err, best_s = err, s
    return best_s, best_err


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else "assets/frames/frame_00012.png"
    # candidate roll: sample luma at Y+off, chroma at Y+off (same expression)
    off = 6.0
    # Build the roll expression. luma & chroma both use the SAME offset.
    roll_expr = (
        f"geq="
        f"lum='p(X, Y+{off})':"
        f"cb='cb(X, Y+{off})':"
        f"cr='cr(X, Y+{off})'"
    )
    base = read_frame(run_vf(src, "null"))
    rolled = read_frame(run_vf(src, roll_expr))

    for name, idx in (("luma(Y)", 0), ("chroma-U", 1), ("chroma-V", 2)):
        ref = vertical_profile(base[idx])
        mov = vertical_profile(rolled[idx])
        s, err = best_shift(ref, mov)
        # plane rows -> luma rows: chroma is half-res, so 1 chroma row = 2 luma rows
        scale = 1 if idx == 0 else 2
        print(f"{name:9s} measured shift = {s:+d} plane-rows "
              f"({s*scale:+d} luma-px), residual={err:.3f}")

    print(f"\nexpected luma shift  = {off:+.1f} luma-px (sampling Y+{off})")
    print(f"expected chroma-U/V  = {'same luma-px' if False else '?'} if geq chroma coords are luma-mapped")


if __name__ == "__main__":
    main()