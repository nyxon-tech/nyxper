// Live captions for one person's sound. For a meeting: one of these for each microphone, and `online` sent to the others
// over whatever the meeting already has.
//
//   const mine = captions({ read: "en", onwords: ({ words }) => …, online: ({ id, raw, clean, other }) => … });
//   await mine.listen(stream);
import { ask, hears, packs, tongues, vad } from "./shelf.js";

/** The languages it understands, and those it can write a translation in. */
export const speaks = Object.keys(hears);
export const writes = ["en", ...speaks.filter((l) => tongues[`en-${l}`])];
/** The files that have to be here before `lang` is heard, or, for "auto", before it can tell which language it hears: [name, bytes]. */
export const needs = (lang) => [vad, lang === "auto" ? ask : [`${hears[lang][0]}.tzf.gz`, ...packs[hears[lang][0]]]];
/** The names of the files that are on this device already. */
export const kept = async () => new Set((await caches.open("nyxper-2").then((c) => c.keys()).catch(() => [])).map((r) => r.url.split("/").pop()));

// 16 kHz is what the models hear: a windowed sinc brings any other rate down to it
const TAP = `registerProcessor("tap", class extends AudioWorkletProcessor {
  r = sampleRate / 16000; half = Math.ceil(16 * this.r); x = new Float32Array(this.half); t = this.half; out = []; taps = new Map();
  kernel(f) {
    const key = Math.round(f * 1e4);
    if (!this.taps.has(key)) {
      const k = Float32Array.from({ length: 2 * this.half }, (_, i) => {
        const d = i - this.half + 1 - f, a = (Math.PI * d) / this.r;
        return ((a ? Math.sin(a) / a : 1) * (0.5 + 0.5 * Math.cos((Math.PI * d) / (this.half + 1)))) / this.r;
      });
      this.taps.set(key, k);
    }
    return this.taps.get(key);
  }
  process([[x]]) {
    if (!x) return true;
    const all = new Float32Array(this.x.length + x.length);
    all.set(this.x); all.set(x, this.x.length);
    for (; this.t + this.half < all.length; this.t += this.r) {
      const at = Math.floor(this.t + 1e-6), k = this.kernel(Math.max(0, this.t - at));
      let s = 0;
      for (let i = 0; i < k.length; i++) s += k[i] * all[at - this.half + 1 + i];
      this.out.push(s);
    }
    const gone = Math.floor(this.t) - this.half;
    this.x = all.slice(gone); this.t -= gone;
    if (this.out.length >= 640) this.port.postMessage(Float32Array.from(this.out.splice(0)));
    return true;
  }
})`;

/**
 * hear: "auto", one language ("fa"), or the ones to choose between (["fa", "en"]).
 * first: with "auto", the language to be ready for; without it the first words decide what is downloaded.
 * likely: with "auto", the languages this person probably speaks. They are found sooner; any other is still found.
 * names: names and terms that will be said, as they should be written: ["Nyxon", "Fourier"]. They settle doubts.
 * read: the language of the readers. What is said in it is translated for the last other language that was spoken.
 * onwords({ words, lang, ms }) may still change; onearly({ early, into }) is their translation.
 * onlang(lang, here): the language it hears now; not here while its model is still coming.
 * onloading({ name, file, got, of }): bytes of a file on its way; `name` is a speech pack, a pair of languages or "voice".
 * online({ id, lang, raw, clean, into, other, again }) is settled; the same id comes again when its translation is ready,
 * and with `again` when a later sentence made a word in it clear that was misheard at first. An empty `raw`: that was no speech.
 */
export function captions({ hear = "auto", first, likely = navigator.languages.map((l) => l.split("-")[0]), read = "en", names = [], onwords, onearly, onended, online, onlang, onloading, onerror } = {}) {
  const { port1, port2 } = new MessageChannel();
  const say = (d) => {
    if (d.words !== undefined) onwords?.(d);
    else if (d.early !== undefined) onearly?.(d);
    else if (d.ended) onended?.(d.ended);
    else if (d.line) online?.(d.line);
    else if (d.lang) onlang?.(d.lang, d.here);
    else if (d.loading) onloading?.(d.loading);
    else if (d.error) onerror?.(new Error(d.error));
  };
  const hire = (role, port) => {
    const w = new Worker(new URL("worker.js", import.meta.url), { type: "module" });
    const ready = new Promise((yes, no) => {
      w.onmessage = ({ data }) => (data.here && yes(), data.ready ? yes() : data.error ? (no(new Error(data.error)), say(data)) : say(data));
      w.onerror = (e) => no(new Error(e.message || "the worker did not start"));
    });
    w.postMessage({ job: "open", role, hear, first, likely, read, names, port }, [port]);
    return [w, ready];
  };
  const [[live, a], [desk, b]] = [hire("live", port1), hire("desk", port2)];
  const ready = Promise.all([a, b]);
  ready.catch(() => {});
  let sound;
  const stop = () => {
    if (!sound) return;
    sound.close();
    sound = undefined;
    live.postMessage({ job: "sound", x: new Float32Array(1600), last: true });
  };
  return {
    /** When it can hear. */
    ready,
    /** Hears this stream until `stop`. What is said while the models load, up to three minutes, is heard afterwards. */
    async listen(stream) {
      stop();
      const ctx = (sound = new AudioContext());
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([TAP], { type: "text/javascript" })));
      if (ctx !== sound) return;
      const node = ctx.createMediaStreamSource(stream);
      const tap = new AudioWorkletNode(ctx, "tap", { numberOfOutputs: 0 });
      tap.port.onmessage = ({ data: x }) => ctx === sound && live.postMessage({ job: "sound", x }, [x.buffer]);
      node.connect(tap);
      await ready;
      return node;
    },
    /** Settles the open sentence. The models stay for the next `listen`; `close` lets them go too. */
    stop,
    close: () => (stop(), live.terminate(), desk.terminate()),
    hear: (l) => [live, desk].forEach((w) => w.postMessage({ job: "hear", hear: l })),
    read: (l) => desk.postMessage({ job: "read", read: l }),
    names: (n) => desk.postMessage({ job: "names", names: n }),
  };
}
