// The engine in a browser, a worker or Node: memory and the exported functions of nyxper.wasm, nothing else.
const read = new TextDecoder();
const write = new TextEncoder();

async function start(wasm) {
  const e = (await WebAssembly.instantiate(wasm, {})).instance.exports;
  e.__wasm_call_ctors?.();
  /** Lends the engine a copy of some bytes for one call. */
  const lend = (views, use) => {
    const at = views.map((v) => {
      const p = e.blood_alloc(v.byteLength || 1, 16) >>> 0;
      if (!p) throw new Error("out of memory");
      new Uint8Array(e.memory.buffer, p, v.byteLength).set(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
      return p;
    });
    try {
      return use(...at);
    } finally {
      at.forEach((p, i) => e.blood_free(p, views[i].byteLength || 1));
    }
  };
  /** The `n` bytes the last call left behind, as text. */
  const fetchText = (n, get, owner) => {
    if (!n) return "";
    const p = e.blood_alloc(n, 16) >>> 0;
    get(owner, p, n);
    const s = read.decode(new Uint8Array(e.memory.buffer, p, n));
    e.blood_free(p, n);
    return s;
  };
  return { e, lend, fetchText };
}

/** Speech to text for everyone in a room. `finals: false` leaves the second, better hearing to `hear` elsewhere. */
export async function openEar(wasm, model, vad, { finals = true } = {}) {
  const { e, lend, fetchText } = await start(wasm);
  const room = lend([model, vad], (m, v) => e.nyxper_open(m, model.byteLength, v, vad.byteLength, finals ? 1 : 0));
  if (!room) throw new Error("not a speech model this engine knows");
  return {
    /** Another person, who speaks `lang`: "fa", "en"; nothing for the model's first language. */
    join(lang = "") {
      const b = write.encode(lang);
      const who = lend([b], (p) => e.nyxper_join(room, p, b.length)) >>> 0;
      if (who === 0xffffffff) throw new Error(`this model does not know ${lang}`);
      return who;
    },
    /** 16 kHz mono Float32Array in; out: { words } that may still change, { from, to, text } settled, in ms, and
     *  { from, text, again: true } for an earlier sentence that a later one made clearer. */
    push(who, x, last = false) {
      const n = lend([x], (p) => e.nyxper_push(room, who, p, x.length, last ? 1 : 0)) >>> 0;
      return fetchText(n, e.nyxper_read, room)
        .split("\n")
        .filter(Boolean)
        .map((l) => {
          if (l[0] === "~") return { words: l.slice(1) };
          const [from, to, text] = l.slice(1).split("\t");
          if (l[0] === "<") return { from: +from, text: to, again: true };
          return { from: +from, to: +to, text };
        });
    },
    /** Hears up to 30 s once more as a whole: slower and more exact. `sure`: 0 at most, far below it for noise or another
     *  language. `again` has earlier calls, by their `id`, whose text this one made clearer. */
    hear(x, lang = "", id = 0) {
      const b = write.encode(lang);
      const [line, ...rest] = fetchText(lend([b, x], (l, p) => e.nyxper_hear(room, id, l, b.length, p, x.length)) >>> 0, e.nyxper_read, room).split("\n");
      const [sure, text] = line.split("\t");
      return { text, sure: sure / 1000, again: rest.map((l) => ({ id: parseInt(l), text: l.slice(l.indexOf("\t") + 1) })) };
    },
    /** Names and terms to listen for. They count in the second hearing, `hear` or `finals`. */
    expect(words) {
      const b = write.encode(words.join("\n"));
      lend([b], (p) => e.nyxper_expect(room, p, b.length));
    },
    /** How many samples ago the utterance that `who` is in began; 0 when they are silent. */
    openFor: (who) => e.nyxper_open_for(room, who) >>> 0,
    /** How sure the words of that utterance are, as in `hear`. */
    sure: (who) => e.nyxper_sure(room, who) / 1000,
    /** A Persian or English sentence without what its speaker took back. */
    mend(text) {
      const b = write.encode(text);
      const p = e.blood_alloc(b.length || 1, 16) >>> 0;
      new Uint8Array(e.memory.buffer, p, b.length).set(b);
      const n = e.nyxper_mend(p, b.length) >>> 0;
      const clean = read.decode(new Uint8Array(e.memory.buffer, p, n));
      e.blood_free(p, b.length || 1);
      return clean;
    },
    close: () => e.nyxper_close(room),
  };
}

/** Translates sentences. `into` only where the two languages do not share a vocabulary. */
export async function openTongue(wasm, model, from, into = new Uint8Array()) {
  const { e, lend, fetchText } = await start(wasm);
  const desk = lend([model, from, into], (m, f, i) => e.nyxper_tongue(m, model.byteLength, f, from.byteLength, i, into.byteLength));
  if (!desk) throw new Error("not a translation model this engine knows");
  return {
    say(text) {
      const b = write.encode(text);
      return fetchText(lend([b], (p) => e.nyxper_say(desk, p, b.length)) >>> 0, e.nyxper_said, desk);
    },
    close: () => e.nyxper_hush(desk),
  };
}

/** Tells the language of speech. */
export async function openAsk(wasm, model) {
  const { e, lend, fetchText } = await start(wasm);
  const asked = lend([model], (m) => e.nyxper_ask(m, model.byteLength));
  if (!asked) throw new Error("not a language model this engine knows");
  return {
    /** The five likeliest languages of up to 30 s of 16 kHz mono speech, best first: [code, 0 to 1]. */
    which: (x) =>
      fetchText(lend([x], (p) => e.nyxper_which(asked, p, x.length)) >>> 0, e.nyxper_told, asked)
        .split("\n")
        .filter(Boolean)
        .map((l) => l.split("\t"))
        .map(([code, p]) => [code, p / 1000]),
  };
}

/** The words of `raw` in order, each with whether it survived in `clean`. A slip comes before what replaced it, so
 *  the two are matched from the end. */
export function slips(raw, clean) {
  const bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const a = raw.split(/\s+/).filter(Boolean);
  const b = clean.split(/\s+/).filter(Boolean);
  let j = b.length - 1;
  const out = [];
  for (let i = a.length - 1; i >= 0; i--) {
    const kept = j >= 0 && bare(a[i]) === bare(b[j]);
    out.unshift({ word: kept ? b[j] : a[i], kept });
    if (kept) j--;
  }
  return out;
}
