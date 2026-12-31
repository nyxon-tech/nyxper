#!/bin/sh
# What nyxper.nyxon.tech has and this repository has not: the translation models, and NYXON's typeface from NYXON's own site.
set -e
cd "$(dirname "$0")/.."
python3 tools/words.py
font=$(curl -fs https://nyxon.tech/en | grep -o '/_next/static/media/[^"\]*woff2' | head -1)
[ -n "$font" ] && curl -fso web/nyxon.woff2 "https://nyxon.tech$font" || echo "no typeface: the page uses the next one"
