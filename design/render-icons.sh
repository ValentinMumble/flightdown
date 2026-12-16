#!/bin/sh
# Renders design/app-icon.svg to the app icons in public/ with headless Chrome (macOS): the iPhone home screen icon
# (180px), the web app's (192 and 512px), and one with room around it for Android's masks. Run it after changing the SVG.
set -e
here=$(cd "$(dirname "$0")" && pwd)
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
work=$(mktemp -d)
render() { # file, its size, the drawing's size in it
  printf '<html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0b0b0c"><img src="file://%s/app-icon.svg" width="%s" height="%s"></body></html>' \
    "$here" "$3" "$3" >"$work/icon.html"
  "$chrome" --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --user-data-dir="$work/profile" \
    --window-size="$2,$2" --screenshot="$here/../public/$1" "file://$work/icon.html" 2>/dev/null
}
render apple-touch-icon.png 180 180
render icon-192.png 192 192
render icon-512.png 512 512
render icon-maskable-512.png 512 420
rm -r "$work"
