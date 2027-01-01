"""python3 tools/shelf.py > web/shelf.js : which file knows which language, where its makers keep it, its size and hash."""
import json, re, struct, time, urllib.request, zlib

def get(url, head=None):
    r = urllib.request.Request(url, headers={"User-Agent": "nyxper", **({"Range": f"bytes=0-{head}"} if head else {})})
    for wait in (1, 3, 9, 0):
        try:
            return urllib.request.urlopen(r, timeout=60).read()
        except OSError:
            if not wait: raise
            time.sleep(wait)

HF = "https://huggingface.co"
REPO = "TelegramMessenger/TinyASR"
MOZ = "https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/translations-models/records"
revision = json.loads(get(f"{HF}/api/models/{REPO}"))["sha"]
files = {f["path"][7:]: [f["size"], f["lfs"]["oid"]] for f in json.loads(get(f"{HF}/api/models/{REPO}/tree/{revision}/models")) if "lfs" in f}

def languages(pack):
    """The codes in a pack's own texts, from its first kilobytes."""
    b = zlib.decompressobj(31).decompress(get(f"{HF}/{REPO}/resolve/{revision}/models/{pack}", 1 << 15))
    at = 4
    def u32():
        nonlocal at
        at += 4
        return struct.unpack_from("<I", b, at - 4)[0]
    def text():
        nonlocal at
        n = struct.unpack_from("<H", b, at)[0]
        at += 2 + n
        return b[at - n:at].decode("utf8", "replace")
    for _ in range(u32()): text(), u32()
    texts = {text(): text() for _ in range(u32())}
    return [texts[f"lang.{k}"] for k in range(99) if f"lang.{k}" in texts]

# what the detector and people call a language, where the pack has another name for it
NAME = {"ku-Kurmanji": "kmr", "ku-Sorani": "ckb"}
packs, hears = {}, {}
for f in sorted(files):
    if not f.endswith(".tzf.gz"): continue
    p = f[:-7]
    packs[p] = files[f]
    langs = languages(f)
    for l in langs:
        # a dialect or a script stands for its language only where the pack has no plain one: the first of them
        n = NAME.get(l) or re.split("[-_]", l)[0]
        if n != l and (n in langs or n in hears and hears[n][0] == p): continue
        # a pack made for one language hears it better than one that shares its room with English
        if n not in hears or (n != "en" and len(p) < len(hears[n][0])) or p == "en-es-it-pt" and n == "en": hears[n] = [p, l]

def age(v):
    m = re.match(r"(\d+)\.(\d+)(a?)(\d*)", v)
    return (not m[3], int(m[1]), int(m[2]), int(m[4] or 0))
best = {}
for r in json.loads(get(MOZ))["data"]:
    if r["fileType"] == "lex": continue
    k = (r["fromLang"], r["toLang"])
    best.setdefault(k, {}).setdefault(r["version"], {})[r["fileType"]] = r["attachment"]
MOZ_NAME = {"nb": "no", "zh-Hans": "zh"}
tongues = {}
for (a, b), versions in sorted(best.items()):
    a, b = MOZ_NAME.get(a, a), MOZ_NAME.get(b, b)
    if "en" not in (a, b) or (b if a == "en" else a) not in hears: continue
    v = versions[max(versions, key=age)]
    words = [v["vocab"]] if "vocab" in v else [v["srcvocab"], v["trgvocab"]]
    tongues[f"{a}-{b}"] = [[f["location"].split("/", 2)[2], f["size"], f["hash"]] for f in [v["model"], *words]]

row = lambda d: "{\n" + "".join(f"  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},\n" for k, v in sorted(d.items())) + "}"
print(f"""// Written by tools/shelf.py: [path, bytes, SHA-256] of every file.
/** Telegram's own files. */
export const speech = "{HF}/{REPO}/resolve/{revision}/models/";
/** A copy of them on our own server, asked first: where Hugging Face is slow, it is not. */
export const near = "https://nyxper.nyxon.tech/speech/";
/** Mozilla's files. Its own server gives them to Firefox only, so this is a copy (tools/words.py), in parts of `part` bytes. */
export const words = "https://nyxper.nyxon.tech/words/";
export const part = {24 << 20};
export const vad = {json.dumps(["silero_vad.onnx.gz", *files["silero_vad.onnx.gz"]])};
export const ask = {json.dumps(["tinylid.bin.gz", *files["tinylid.bin.gz"]])};
/** The speech packs. */
export const packs = {row(packs)};
/** Language: its pack, and what the pack calls it. */
export const hears = {row(hears)};
/** From-to: the translation model and its vocabularies. */
export const tongues = {row(tongues)};""")
