#!/bin/sh
# Renders design/app-icon.svg to the app icons in public/ with headless Chrome (macOS): the iPhone home screen icon
# (180px), the web app's (192 and 512px), and one with room around it for Android's masks. Run it after changing the SVG.
set -e
here=$(cd "$(dirname "$0")" && pwd)
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
work=$(mktemp -d)
# Drawn at 1024px, then scaled down: headless Chrome opens no window under about 500px, and a small icon came out blank.
render() { # file, its size, the drawing's share of it in %
  printf '<html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0b0b0c"><img src="file://%s/app-icon.svg" style="width:%s%%"></body></html>' \
    "$here" "$3" >"$work/icon.html"
  "$chrome" --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --user-data-dir="$work/profile" \
    --window-size=1024,1024 --screenshot="$work/icon.png" "file://$work/icon.html" 2>/dev/null
  sips -z "$2" "$2" "$work/icon.png" --out "$here/../public/$1" >/dev/null
}
render apple-touch-icon.png 180 100
render icon-192.png 192 100
render icon-512.png 512 100
render icon-maskable-512.png 512 82
rm -r "$work"
