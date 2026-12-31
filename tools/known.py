"""known.py ENG PES MASSIVE_FA.jsonl > src/known.blood

The short words that other words begin with ("in", "in-side"): somebody who says one of them before such a word has
not broken a word off. Counted in Tatoeba's sentences (CC BY 2.0) and MASSIVE's (CC BY 4.0)."""
import collections, json, sys

def count(lines):
    c = collections.Counter()
    for l in lines:
        for w in l.split(): c["".join(x for x in w.lower() if x.isalnum())] += 1
    return c

def known(c, least):
    w = sorted(x for x in c if c[x] >= least)
    return [a for a, b in zip(w, w[1:]) if len(a) <= 6 and b.startswith(a) and a.isalpha()]

last = lambda path: (l.rstrip("\n").split("\t")[-1] for l in open(path, encoding="utf8"))
en, fa = count(last(sys.argv[1])), count(last(sys.argv[2])) + count(json.loads(l)["utt"] for l in open(sys.argv[3], encoding="utf8"))
print("/// Written by tools/known.py: short words that longer ones begin with.\nnamespace nyxper\n")
print(f'pub const KNOWN: str = " {" ".join(known(en, 100) + known(fa, 4))} "')
