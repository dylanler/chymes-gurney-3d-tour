#!/usr/bin/env bash
# Encode a complete, fresh set of Blender frames with the existing narration.
set -euo pipefail
cd "$(dirname "$0")/.."
for ((i=0;i<792;i++)); do
    printf -v frame '.work/frames/%04d.jpg' "$i"
    test -s "$frame" || { echo "Missing frame $frame" >&2; exit 1; }
done
ffmpeg -loglevel error -y -framerate 24 -i .work/frames/%04d.jpg -i .work/mix.wav \
    -map 0:v:0 -map 1:a:0 -t 33 -c:v libx264 -preset medium -pix_fmt yuv420p \
    -crf 17 -maxrate 3200k -bufsize 4000k -c:a aac -b:a 128k -movflags +faststart .work/walkthrough.mp4
test "$(stat -c %s .work/walkthrough.mp4)" -lt 15000000
mv .work/walkthrough.mp4 public/walkthrough.mp4
