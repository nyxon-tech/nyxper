"""python3 tools/words.py : Telegram's speech models into web/speech/, Mozilla's translation models into web/words/ in parts of 24 MiB."""
import hashlib, os, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web")
FROM = "https://firefox-settings-attachments.cdn.mozilla.net/main-workspace/translations-models/"
PART = 24 << 20
shelf = open(os.path.join(ROOT, "shelf.js"), encoding="utf8").read()
FILE = r'\["([^"]+)", (\d+), "([0-9a-f]{64})"\]'
half = shelf.index("export const tongues")
speech = re.search(r'speech = "([^"]+)"', shelf)[1]
packs = [(f"{k}.tzf.gz", size, sha) for k, size, sha in re.findall(r'"([^"]+)": \[(\d+), "([0-9a-f]{64})"\]', shelf[:half])]
files = [("speech", speech, *f) for f in re.findall(FILE, shelf[:half]) + packs] + [("words", FROM, *f) for f in sorted(set(re.findall(FILE, shelf[half:])))]
for d in ("speech", "words"): os.makedirs(os.path.join(ROOT, d), exist_ok=True)

def bring(f):
    kind, home, name, size, sha = *f[:3], int(f[3]), f[4]
    parts = [os.path.join(ROOT, kind, f"{name}.{i}") for i in range(-(-size // PART))] if kind == "words" else [os.path.join(ROOT, kind, name)]
    step = PART if kind == "words" else size
    if sum(os.path.getsize(p) for p in parts if os.path.exists(p)) == size: return
    for wait in (2, 10, 30, 0):
        try:
            b = urllib.request.urlopen(urllib.request.Request(home + name, headers={"User-Agent": "nyxper"}), timeout=90).read()
            if hashlib.sha256(b).hexdigest() == sha: break
        except OSError as e:
            print(name, e, file=sys.stderr)
        time.sleep(wait)
    else:
        sys.exit(f"{name} did not arrive")
    for i, p in enumerate(parts):
        with open(p, "wb") as o: o.write(b[i * step:(i + 1) * step])

with ThreadPoolExecutor(6) as pool:
    for i, _ in enumerate(pool.map(bring, files), 1):
        if i % 20 == 0 or i == len(files): print(i, "of", len(files), flush=True)
with open(os.path.join(ROOT, "speech", "README.txt"), "w") as o:
    o.write("Speech models of TinyASR by Telegram, unchanged. Apache License 2.0. Their source: https://github.com/dkaraush/tinyasr\n")
with open(os.path.join(ROOT, "words", "README.txt"), "w") as o:
    o.write("Translation models of Mozilla Firefox, unchanged, cut into parts of 24 MiB: put <name>.0, <name>.1 ... one after the other.\n"
            "Mozilla Public License 2.0, https://mozilla.org/MPL/2.0/. Their source: https://github.com/mozilla/translations\n")
