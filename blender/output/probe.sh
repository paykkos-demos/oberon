#!/bin/zsh
FF=/Users/paykko/projects/oberon/node_modules/ffmpeg-static/ffmpeg
SRC=/Users/paykko/projects/oberon/assets/frames
OUT=/Users/paykko/projects/oberon/blender/output

# "Really bad signal" CRT chain with vertical roll (scroll)
VF="eq=brightness=0.11:contrast=1.14:saturation=1.40:gamma=1.16,tmix=frames=5:weights='1 0.6 0.3 0.15 0.05',scroll=vertical=0.045,rgbashift=rh=3:rv=1:bh=-3:bv=-2,chromashift=cbh=2:crh=-2,noise=alls=22:allf=t+u,geq=lum='p(X,Y)*(if(eq(mod(Y,2),0),0.74,1.0))+20*sin(2*PI*(Y/192+T*1.6))+6':cb='cb(X,Y)':cr='cr(X,Y)',vignette=angle=PI/4.2,eq=brightness=0.0:contrast=1.04:saturation=1.10"

# Render probe frames at several timestamps
for f in 00060 00180 00360 00540 00660; do
  $FF -y -hide_banner -loglevel error -i "$SRC/frame_$f.png" -vf "$VF" -frames:v 1 "$OUT/crt_$f.png"
done

# Report stats for each
for f in 00060 00180 00360 00540 00660; do
  echo "=== frame $f ==="
  $FF -hide_banner -loglevel info -i "$OUT/crt_$f.png" \
    -vf "signalstats,metadata=print:file=-" \
    -frames:v 1 -f null - 2>&1 | grep -iE 'signalstats\.(YAVG|YMIN|YMAX|SATAVG)'
done