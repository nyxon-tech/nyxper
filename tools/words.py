"""python3 tools/words.py : the translation models from Mozilla into web/words/, in parts a static host takes (24 MiB)."""
import hashlib, os, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web")
FROM = "https://firefox-settings-attachments.cdn.mozilla.net/main-workspace/translations-models/"
PART = 24 << 20
shelf = open(os.path.join(ROOT, "shelf.js"), encoding="utf8").read()
files = sorted(set(re.findall(r'\["([^"]+)", (\d+), "([0-9a-f]{64})"\]', shelf[shelf.index("export const tongues"):])))
os.makedirs(os.path.join(ROOT, "words"), exist_ok=True)

def bring(f):
    name, size, sha = f[0], int(f[1]), f[2]
    parts = [os.path.join(ROOT, "words", f"{name}.{i}") for i in range(-(-size // PART))]
    if sum(os.path.getsize(p) for p in parts if os.path.exists(p)) == size: return
    for wait in (2, 10, 30, 0):
        try:
            b = urllib.request.urlopen(urllib.request.Request(FROM + name, headers={"User-Agent": "nyxper"}), timeout=90).read()
            if hashlib.sha256(b).hexdigest() == sha: break
        except OSError as e:
            print(name, e, file=sys.stderr)
        time.sleep(wait)
    else:
        sys.exit(f"{name} did not arrive")
    for i, p in enumerate(parts):
        with open(p, "wb") as o: o.write(b[i * PART:(i + 1) * PART])

with ThreadPoolExecutor(6) as pool:
    for i, _ in enumerate(pool.map(bring, files), 1):
        if i % 20 == 0 or i == len(files): print(i, "of", len(files), flush=True)
with open(os.path.join(ROOT, "words", "README.txt"), "w") as o:
    o.write("Translation models of Mozilla Firefox, unchanged, cut into parts of 24 MiB: put <name>.0, <name>.1 ... one after the other.\n"
            "Mozilla Public License 2.0, https://mozilla.org/MPL/2.0/. Their source: https://github.com/mozilla/translations\n")
