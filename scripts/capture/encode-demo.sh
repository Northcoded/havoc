#!/usr/bin/env bash
# Turns the recorded WebM into the README demo: an H.264 MP4 and a palette-optimised GIF.
#   bash scripts/capture/encode-demo.sh   (needs ffmpeg)
set -euo pipefail
cd "$(dirname "$0")/../.."
in=docs/assets/demos/raw/demo.webm
out=docs/assets/demos
# skip the first half second (blank page while the recorder starts)
ffmpeg -v error -y -ss 0.5 -i "$in" -vf "scale=1280:-2:flags=lanczos,fps=30" -c:v libx264 -preset veryfast -crf 26 -pix_fmt yuv420p -movflags +faststart -an "$out/demo.mp4"
ffmpeg -v error -y -ss 0.5 -i "$in" -vf "fps=10,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=80:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" "$out/demo.gif"
ls -la "$out"/demo.*
