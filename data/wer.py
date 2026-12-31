"""WER/CER of hypothesis files (mode, clip, seconds, cpu seconds, ..., text) against the texts of FLEURS."""
import re, sys, collections, unicodedata
MAP = str.maketrans({"ي": "ی", "ك": "ک", "ۀ": "ه", "ة": "ه", "أ": "ا", "إ": "ا", "ؤ": "و", "ٱ": "ا", "‌": " ", "‏": " ", "‎": " ", "ـ": None})
DIG = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
def norm(s):
    s = unicodedata.normalize("NFC", s).translate(MAP).translate(DIG).lower()
    s = "".join(c for c in s if unicodedata.category(c) not in ("Mn", "Cf"))
    return re.sub(r"[^\w]+", " ", s).replace("_", " ").split()
def dist(a, b):
    p = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q = [i]
        for j, y in enumerate(b, 1): q.append(min(p[j] + 1, q[-1] + 1, p[j - 1] + (x != y)))
        p = q
    return p[-1]
if __name__ == "__main__":
    ref = {}
    for l in open(sys.argv[1], encoding="utf8"):
        f = l.rstrip("\n").split("\t"); ref[f[1]] = f[2]
    S = collections.defaultdict(lambda: [0] * 7)
    for p in sys.argv[2:]:
        for l in open(p, encoding="utf8"):
            m, n, sec, cpu, *_, t = l.rstrip("\n").split("\t")
            r, h = norm(ref[n.split("/")[-1]]), norm(t); s = S[m]
            s[0] += dist(r, h); s[1] += len(r); s[2] += dist("".join(r), "".join(h)); s[3] += len("".join(r)); s[4] += float(sec); s[5] += float(cpu); s[6] += 1
    for m, s in S.items(): print(f"{m:10} clips {s[6]:4} WER {100*s[0]/s[1]:6.2f}  CER(no spaces) {100*s[2]/s[3]:6.2f}  audio {s[4]:7.1f}s  time {s[5]:7.2f}s  {s[4]/max(s[5],1e-9):6.1f}x realtime")
