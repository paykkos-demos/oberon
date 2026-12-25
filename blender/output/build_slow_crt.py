#!/usr/bin/env python3
"""Build the slow, loopable CRT chain and encode assets/oberon_uranus_crt_slow.mp4.

Design goals:
  * ~5x slower vertical roll than the fast `scroll` version, and PERIODIC so it loops.
  * All time-dependent effects periodic over 24s (integer cycle counts).
  * Luma/chroma re-synced under the roll (chroma sampled at half the luma offset).
  * tmix given a periodic history so the loop point has no filter-induced seam.

Roll: off(t) = A*sin(2*PI*t/24). Peak rate = A*2*PI/24. A=6 -> 1.57 px/s
      (~5x slower than the old constant 7.68 px/s). Chroma samples off/2.
Hum bar: T*38/24 -> exactly 38 cycles over 24s (the old T*1.6 gave 38.4, non-integer).

tmix periodicity: a constant scroll can never loop (travel must be a multiple of 192px),
and a cold tmix start has no "previous frames". We prepend the last 4 frames so tmix
always sees a full 5-frame window, then trim the 4 warm-up frames.
"""
import subprocess, sys, os, shutil

FF = "./node_modules/ffmpeg-static/ffmpeg"
SRC = "assets/frames/frame_%05d.png"
OUT = "assets/oberon_uranus_crt_slow.mp4"
TAIL_DIR = "blender/output/tail"

A = 6.0          # luma roll amplitude in px
# chroma samples half the luma offset -> off/2 = 3*sin(...)
ROLL = (
    f"geq=lum='p(X, Y+{A}*sin(2*PI*T/24))'"
    f":cb='cb(X, Y+{A/2}*sin(2*PI*T/24))'"
    f":cr='cr(X, Y+{A/2}*sin(2*PI*T/24))'"
)

VF = (
    "eq=brightness=0.11:contrast=1.14:saturation=1.40:gamma=1.16,"
    "tmix=frames=5:weights='1 0.6 0.3 0.15 0.05',"
    f"{ROLL},"
    "rgbashift=rh=3:rv=1:bh=-3:bv=-2,"
    "chromashift=cbh=2:crh=-2,"
    "noise=alls=22:allf=t+u,"
    "geq=lum='p(X,Y)*(if(eq(mod(Y,2),0),0.74,1.0))+20*sin(2*PI*(Y/192+T*38/24))+6'"
    ":cb='cb(X,Y)':cr='cr(X,Y)',"
    "vignette=angle=PI/4.2,"
    "eq=brightness=0.0:contrast=1.04:saturation=1.10"
)


def build_tail():
    """Copy the last 4 source frames (0-based 716..719 = files 00717..00720)
    into TAIL_DIR as tail_%03d.png so they form a clean 4-frame image2 sequence."""
    shutil.rmtree(TAIL_DIR, ignore_errors=True)
    os.makedirs(TAIL_DIR, exist_ok=True)
    # 0-based frames 716..719 -> 1-based files frame_00717..frame_00720
    for i, fnum in enumerate(range(717, 721)):
        src = f"assets/frames/frame_{fnum:05d}.png"
        dst = os.path.join(TAIL_DIR, f"tail_{i:03d}.png")
        shutil.copyfile(src, dst)


def main():
    build_tail()

    # Input 0 = main sequence (720 frames). Input 1 = tail (4 frames, the wrap-around
    # history). concat [tail][main] gives tmix a full 5-frame window for every output
    # frame; the 4 warm-up (tail) frames are trimmed off at the end.
    tail_src = os.path.join(TAIL_DIR, "tail_%03d.png")
    fc = (
        f"[1:v]fps=30,setpts=PTS-STARTPTS[tail];"
        f"[0:v]fps=30,setpts=PTS-STARTPTS[main];"
        f"[tail][main]concat=n=2:v=1:a=0[joined];"
        f"[joined]{VF}[fx];"
        f"[fx]trim=start_frame=4:end_frame=724,setpts=PTS-STARTPTS[v]"
    )
    cmd = [FF, "-y", "-hide_banner", "-loglevel", "error",
           "-framerate", "30", "-i", SRC,
           "-framerate", "30", "-i", tail_src,
           "-filter_complex", fc,
           "-map", "[v]",
           "-r", "30",
           "-c:v", "libx264", "-pix_fmt", "yuv420p",
           "-crf", "18", "-preset", "medium",
           "-movflags", "+faststart",
           OUT]
    print("encoding...")
    p = subprocess.run(cmd)
    if p.returncode != 0:
        sys.exit("encode failed")
    print("done ->", OUT)


if __name__ == "__main__":
    main()
