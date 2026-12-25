#!/usr/bin/env python3
"""Verify the periodic-roll geq expression re-syncs luma & chroma.

Applies a candidate roll to a single source frame, reads raw yuv420p, and
cross-correlates vertical profiles of each plane against the un-rolled source to
recover the actual pixel displacement. Compares the "same offset" (tear) vs the
"half offset on chroma" (sync) strategies.
"""
import subprocess, sys, numpy as np

FF = "./node_modules/ffmpeg-static/ffmpeg"
W, H = 256, 192
CW, CH = W // 2, H // 2


def run_vf(src, vf):
    cmd = [FF, "-hide_banner", "-loglevel", "error",
           "-i", src, "-vf", vf,
           "-f", "rawvideo", "-pix_fmt", "yuv420p", "-"]
    p = subprocess.run(cmd, capture_output=True)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.decode())
    return p.stdout


def read_frame(raw):
    a = np.frombuffer(raw, dtype=np.uint8)
    y = a[: W * H].reshape(H, W).astype(np.float64)
    u = a[W * H: W * H + CW * CH].reshape(CH, CW).astype(np.float64)
    v = a[W * H + CW * CH:].reshape(CH, CW).astype(np.float64)
    return y, u, v


def vertical_profile(plane):
    return plane.mean(axis=1)


def best_shift(ref, mov, search=40):
    best_s, best_err = 0, None
    n = len(ref)
    for s in range(-search, search + 1):
        lo, hi = max(0, -s), min(n, n - s)
        if hi <= lo:
            continue
        a = ref[lo:hi]
        b = mov[lo + s: hi + s]
        err = np.abs(a - b).mean()
        if best_err is None or err < best_err:
            best_err, best_s = err, s
    return best_s, best_err


def measure(label, off, chroma_div):
    """chroma_div: divisor applied to the offset for cb/cr sampling (2 => half)."""
    luma_expr = f"p(X, Y+{off})"
    chroma_expr = f"cb(X, Y+{off}/{chroma_div})" if chroma_div != 1 else f"cb(X, Y+{off})"
    roll = (f"geq=lum='{luma_expr}'"
            f":cb='{chroma_expr}'"
            f":cr='cr(X, Y+{off}/{chroma_div})'")
    src = "assets/frames/frame_00012.png"
    base = read_frame(run_vf(src, "null"))
    rolled = read_frame(run_vf(src, roll))
    print(f"\n=== {label} (luma off={off}, chroma /{chroma_div}) ===")
    for name, idx, scale in (("luma(Y)", 0, 1), ("chroma-U", 1, 2), ("chroma-V", 2, 2)):
        ref = vertical_profile(base[idx])
        mov = vertical_profile(rolled[idx])
        s, err = best_shift(ref, mov)
        print(f"  {name:9s} measured shift = {s:+d} plane-rows "
              f"({s*scale:+d} luma-px), residual={err:.3f}")


if __name__ == "__main__":
    off = 6.0
    measure("SAME offset (expected tear)", off, 1)
    measure("HALF offset on chroma (expected sync)", off, 2)
