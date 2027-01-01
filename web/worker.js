// Two of these run behind captions.js. "live" listens and never waits; "desk" hears each finished sentence once more,
// takes out the slips and translates.
import { openAsk, openEar, openTongue } from "./nyxper.js";
import * as shelf from "./shelf.js";

const RATE = 16000;
/** What the voice detector lets an utterance keep from before its first word. */
const BEFORE = RATE / 2;
/** The slip rules know these languages. */
const SLIPS = ["fa", "en"];

let wasm, vad, ask, port;
/** When `wasm` and `vad` are here. */
let base;
/** The one language to hear, or the ones to choose between; neither: any. And the names to listen for. */
let one, among, likely = [], names = [];

// ---- models: from the cache, or once from the people who made them

/** Brings a file into `all` at `at`, from whichever of its homes gives it; `got` of it is here. A line that breaks, or
 *  says nothing for 20 seconds, goes on where it stopped; it gives up when nothing more comes. */
async function bring(homes, all, at, size, got, signal, tell) {
  for (let tries = 0, last; got < size; tries++) {
    if (tries === homes.length * 3) throw last;
    const home = homes[tries % homes.length], before = got;
    const line = new AbortController(), cut = () => line.abort();
    signal?.throwIfAborted();
    let silence = setTimeout(cut, 20000);
    signal?.addEventListener("abort", cut);
    try {
      if (tries >= homes.length) await new Promise((r) => setTimeout(r, 1500));
      const r = await fetch(home, { signal: line.signal, headers: got ? { Range: `bytes=${got}-` } : {} });
      if (!r.ok) throw new Error(`${new URL(home).host} answered ${r.status}`);
      if (r.status !== 206) got = 0;
      for (const body = r.body.getReader(); ; ) {
        const { done, value } = await body.read();
        if (done || got + value.length > size) break;
        all.set(value, at + got);
        tell((got += value.length));
        clearTimeout(silence);
        silence = setTimeout(cut, 20000);
      }
      last = new Error("the connection broke");
    } catch (e) {
      last = e;
    } finally {
      clearTimeout(silence);
      signal?.removeEventListener("abort", cut);
    }
    if (got > before) tries = -1;
  }
}

/** A file is kept in pieces while it comes, so whoever closes the page half way does not begin again. */
const PIECE = 4 << 20;

async function get(base, [path, size, hash], name, signal) {
  const url = base + path;
  const tell = (got) => postMessage({ loading: { name, file: path, got, of: size } });
  // both workers may want it at once: the second finds it in the cache
  const bytes = await navigator.locks.request(url, async () => {
    const cache = await caches.open("nyxper-2").catch(() => undefined);
    const kept = await cache?.match(url);
    if (kept) return new Uint8Array(await kept.arrayBuffer());
    const all = new Uint8Array(size);
    const piece = (at) => `${url}?from=${at}`;
    let saved = 0;
    for (let p; (p = await cache?.match(piece(saved))); saved += PIECE) all.set(new Uint8Array(await p.arrayBuffer()), saved);
    const had = saved;
    const came = (got) => {
      tell(got);
      for (; got >= saved + PIECE; saved += PIECE) cache?.put(piece(saved), new Response(all.slice(saved, saved + PIECE))).catch(() => {});
    };
    if (base === shelf.speech) await bring([shelf.near + path, url], all, 0, size, had, signal, came);
    else
      for (let at = had - (had % shelf.part); at < size; at += shelf.part)
        await bring([`${url}.${at / shelf.part}`], all, at, Math.min(shelf.part, size - at), Math.max(0, had - at), signal, (got) => came(at + got));
    for (; saved >= 0; saved -= PIECE) cache?.delete(piece(saved)).catch(() => {});
    const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", all));
    if ([...sum].map((b) => b.toString(16).padStart(2, "0")).join("") !== hash) throw new Error(`${path} did not arrive whole`);
    await cache?.put(url, new Response(all)).catch(() => {});
    return all;
  });
  tell(size);
  return path.endsWith(".gz") ? new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()) : bytes;
}

/** Keeps the last `most` things that `make` made. */
function few(most, make) {
  const kept = new Map();
  const take = (key) => {
    const it = kept.get(key) ?? make(key);
    kept.delete(key);
    kept.set(key, it);
    it.catch(() => kept.delete(key));
    if (kept.size > most) kept.delete(kept.keys().next().value);
    return it;
  };
  return Object.assign(take, { has: (key) => kept.has(key) });
}
/** What ends a download that nobody waits for any more. */
const ends = {};
const pack = few(2, async (name) => {
  const { signal } = (ends[name] = new AbortController());
  const [bytes] = await Promise.all([get(shelf.speech, [`${name}.tzf.gz`, ...shelf.packs[name]], name, signal), base]);
  const e = await openEar(wasm, bytes, vad, { finals: false });
  return Object.assign(e, { people: {}, names: [] });
});
const tongue = few(3, async (pair) => openTongue(wasm, ...(await Promise.all(shelf.tongues[pair].map((f) => get(shelf.words, f, pair))))));

/** What tells the languages apart. Whoever says which one to hear does not need it. */
let asking;
const detector = () => (asking ??= Promise.all([get(shelf.speech, shelf.ask, "voice"), base]).then(([m]) => openAsk(wasm, m)).then((a) => (ask = a)).catch((e) => ((asking = undefined), Promise.reject(e))));

// ---- which language

/** Ears that believe what they hear this little may be hearing another language: then somebody else is asked. Persian,
 *  on the telephone too, stays above it in Persian ears; 65 other languages do not. */
const DOUBT = -0.17;
/** How much more the ears of the other language have to believe it. */
const MORE = 0.05;
/** To leave a language that is already being heard takes more than to find the first one. Of 348 clips in 29 languages
 *  that went on in their own, this kept every one from 4 s on, and English that really began was still followed. */
const TURN = 0.8;
/** When this much of the answer lies with the languages this person is likely to speak, the choice is between those:
 *  in 2 s of speech 64 of 100 are sure instead of 45, and no more of them wrong. */
const OURS = 0.4;

/** Persian ears write English in English letters, and believe it: a line with more letters of ours than its own. */
function strange(text, l) {
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return new Intl.Locale(l).maximize().script !== "Latn" && latin * 2 > (text.match(/\p{L}/gu)?.length ?? 0);
}

/** The language of some speech, when it is sure enough, and never less sure than `least`. */
function sure(x, least = 0) {
  if (!ask) return;
  let top = ask.which(x).filter(([l]) => shelf.hears[l]);
  const ours = top.filter(([l]) => (among ?? likely).includes(l));
  const all = ours.reduce((a, [, p]) => a + p, 0);
  if (all > (among ? 0.2 : OURS)) top = ours.map(([l, p]) => [l, p / all]);
  else if (among) top = ours;
  const s = x.length / RATE;
  const [l, p] = top[0] ?? [];
  return l && p >= Math.max(least, s < 2 ? 0.85 : s < 4 ? 0.75 : 0.6) ? l : undefined;
}

// ---- live

/** The last three minutes of sound: what is said while a model is on its way is heard afterwards. */
const past = new Float32Array(RATE * 180);
let heard = 0;
const cut = (from, to) => {
  const at = Math.max(from, heard - past.length, 0);
  return Float32Array.from({ length: Math.max(0, to - at) }, (_, i) => past[(at + i) % past.length]);
};
/** Whose ears: the pack, and the person in it. */
let ear, me, lang;
/** The language whose pack is on its way, the sample to go on from when it is here, and where the ears of before stopped. */
let going, since, left, over = false;
let asked = 0;
/** The words of the open sentence. */
let saying = "";
/** Unfinished words go to the desk one at a time: while it is busy only the newest wait. */
let busy = false, next;

function early(words) {
  if (busy) return void (next = words);
  next = undefined;
  if ((busy = !!words)) port.postMessage({ early: words, lang });
}

/** From sample `from` on it is `l` that is spoken. */
async function turnTo(l, from) {
  if (l === (going ?? lang)) return;
  if (!going) [since, left] = [from, heard];
  else {
    since = Math.min(since, from);
    if (shelf.hears[going][0] !== shelf.hears[l][0]) ends[shelf.hears[going][0]]?.abort();
  }
  going = l;
  const [name, code] = shelf.hears[l];
  if (!pack.has(name)) postMessage({ lang: l, here: false });
  const e = await pack(name).catch((e) => {
    // somebody chose another meanwhile
    if (going !== l) return;
    // it did not come: the ears that are here go on where they stopped
    going = undefined;
    if (ear) postMessage({ lang, here: true }), catchUp(left);
    throw e;
  });
  if (!e || going !== l) return;
  // what the wrong ears made of it is forgotten
  if (ear?.openFor(me.who)) (ear.push(me.who, new Float32Array(), true), (next = undefined));
  [ear, lang, going] = [e, l, undefined];
  me = e.people[l] ??= { who: e.join(code), fed: 0 };
  postMessage({ lang, here: true });
  port.postMessage({ soon: lang });
  catchUp(since);
}

/** Hears what was said from sample `from` until now, in pieces, as it was said, or two sentences become one. */
function catchUp(from) {
  const missed = cut(from, heard);
  for (let i = 0; i < missed.length; i += 5120) {
    const x = missed.subarray(i, i + 5120);
    push(x, over && i + 5120 >= missed.length, heard - missed.length + i + x.length);
  }
}

/** `x` ends at sample `end`. */
function push(x, last = false, end = heard) {
  const t = performance.now();
  const news = ear.push(me.who, x, last);
  const ms = performance.now() - t;
  me.fed += x.length;
  const before = end - me.fed;
  for (const n of news) {
    if (n.words !== undefined) {
      saying = n.words;
      postMessage({ words: n.words, lang, ms });
      if (n.words.includes(" ") || n.words.length > 8) early(n.words);
    } else {
      next = undefined;
      const [from, to] = [before + n.from * 16, before + n.to * 16];
      const x = cut(from, Math.min(to + 4096, heard));
      const id = Math.round(from / 16);
      postMessage({ ended: { id, lang, text: n.text } });
      port.postMessage({ id, lang, text: n.text, x }, [x.buffer]);
    }
  }
}

/** How many seconds into an utterance to look whether the ears believe it. */
const LOOKS = [1.5, 2.5, 4, 7];
function doubt() {
  const open = ear.openFor(me.who);
  if (!open) return void (asked = 0);
  if (asked >= LOOKS.length || open < BEFORE + LOOKS[asked] * RATE) return;
  asked++;
  const odd = strange(saying, lang);
  if (!odd && ear.sure(me.who) >= DOUBT) return;
  const x = cut(heard - open + BEFORE / 2, heard);
  port.postMessage({ doubt: x, lang, odd }, [x.buffer]);
}

let quiet = 1, loud = 0, began;
/** No ears are here yet: the first words that are not noise decide which to get, unless somebody chose. */
function wonder(x, last) {
  const level = Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
  if (level > 0) quiet = Math.min(quiet, level);
  if (ask && last && began !== undefined && loud > RATE / 3) {
    const [l] = one ? [one] : ask.which(cut(began, heard)).find(([l]) => shelf.hears[l] && (!among || among.includes(l))) ?? [];
    if (l) turnTo(l, began).catch(fail);
    return;
  }
  if (level < Math.max(0.0008, 4 * quiet)) return;
  began ??= heard - x.length - BEFORE;
  loud += x.length;
  if (!ask || loud < RATE * 1.2 || asked > loud) return;
  asked = loud + BEFORE;
  const l = one || sure(cut(Math.max(began, heard - 10 * RATE), heard));
  if (l) turnTo(l, began).catch(fail);
}

// ---- desk

let read = "en", spoken = [];
/** The models that lead from one language to another, through English where there is no straight way. */
function way(from, to) {
  if (from === to) return;
  const all = shelf.tongues[`${from}-${to}`] ? [`${from}-${to}`] : [`${from}-en`, `en-${to}`];
  return all.every((p) => shelf.tongues[p]) ? all : undefined;
}
/** Whoever speaks the language of the readers is translated for the others who spoke. */
const target = (l) => (l !== read ? read : spoken.find((s) => s !== read));

/** What the first sentence in `l` will need is got before it is said. Who needs it later says so when it does not come. */
let latest;
function prepare(l = latest) {
  latest = l;
  const pairs = l && target(l) && way(l, target(l));
  if (l) pack(shelf.hears[l][0]).catch(() => {});
  for (const p of pairs || []) tongue(p).catch(() => {});
}

async function carry(text, pairs) {
  for (const p of pairs) text = (await tongue(p)).say(text);
  return text;
}

/** Hears a finished utterance with the ears of `l`. */
async function hear(l, x, id) {
  const [name, code] = shelf.hears[l];
  const e = await pack(name);
  if (e.names !== names) e.expect((e.names = names));
  return { e, lang: l, ...e.hear(x, code, id) };
}

async function settle({ id, lang, x }) {
  let it = await hear(lang, x, id);
  const odd = strange(it.text, lang);
  if (!one && (odd || it.sure < DOUBT) && x.length > BEFORE + RATE) {
    const l = sure(x.subarray(BEFORE / 2, 10 * RATE), odd ? 0 : TURN);
    const its = l && l !== lang && (await hear(l, x, id));
    if (its?.text && its.sure > it.sure + (odd ? -MORE : MORE)) port.postMessage({ turn: (it = its).lang });
  }
  const { e, text: raw, again } = it;
  lang = it.lang;
  spoken = [lang, ...spoken.filter((s) => s !== lang)];
  await tell(e, { id, lang, raw });
  // an earlier line with a word in it that only now became clear
  for (const old of again) await tell(e, { id: old.id, lang, raw: old.text, again: true });
}

/** Takes the slips out of a line, translates it and posts it. */
async function tell(e, line) {
  const { lang, raw } = line;
  line.clean = SLIPS.includes(lang) ? e.mend(raw) : raw;
  const into = target(lang);
  const pairs = into && way(lang, into);
  if (!pairs || !line.clean) return postMessage({ line });
  if (!pairs.every(tongue.has)) postMessage({ line });
  const other = await carry(line.clean, pairs).catch((e) => (fail(e), undefined));
  postMessage({ line: { ...line, into, other } });
}

/** The live ears do not believe what they hear. */
function wrong({ doubt: x, lang, odd }) {
  const l = !one && sure(x, odd ? 0 : TURN);
  if (l && l !== lang) port.postMessage({ turn: l });
}

async function hint({ early: text, lang }) {
  const pairs = target(lang) && way(lang, target(lang));
  // a model that is still coming is waited for by the sentence, not by every few words of it
  if (pairs?.every(tongue.has)) postMessage({ early: await carry(text, pairs), into: target(lang) });
}

// ---- both

const fail = (e) => postMessage({ error: String(e.message ?? e) });
let desk = Promise.resolve();

const jobs = {
  async open({ role, hear, first, likely: ours, read: r, names: n, port: p }) {
    port = p;
    names = n;
    likely = ours;
    jobs.hear({ hear });
    read = r;
    base = Promise.all([fetch(new URL("nyxper.wasm", import.meta.url)).then((r) => r.arrayBuffer()), get(shelf.speech, shelf.vad, "voice")]).then((all) => ([wasm, vad] = all));
    const asks = !one && detector();
    if (asks) asks.catch(role === "live" && first ? fail : () => {});
    if (role === "desk") {
      port.onmessage = ({ data }) =>
        data.soon ? prepare(data.soon) : (desk = desk
          .then(() => (data.early ? hint(data) : data.doubt ? wrong(data) : settle(data)))
          .catch((e) => {
            fail(e);
            // a second hearing was not possible: the live words stand
            if (data.text) postMessage({ line: { id: data.id, lang: data.lang, raw: data.text, clean: data.text } });
          })
          .then(() => data.early && port.postMessage({ free: true })));
    } else {
      port.onmessage = ({ data }) => {
        if (data.turn) one || turnTo(data.turn, heard - (ear?.openFor(me.who) ?? 0)).catch(fail);
        else (busy = false), early(next);
      };
      if (one || first) await turnTo(one || first, 0);
      else if ((await asks, over)) wonder(new Float32Array(1), true);
    }
    await base;
    postMessage({ ready: true });
  },
  sound({ x, last }) {
    for (let i = 0; i < x.length; i++) past[(heard + i) % past.length] = x[i];
    heard += x.length;
    over = last;
    if (going) return;
    if (!ear) return wonder(x, last);
    push(x, last);
    if (!one) doubt();
  },
  hear({ hear }) {
    one = shelf.hears[hear] && hear;
    among = Array.isArray(hear) ? hear : undefined;
    if (!one && base) detector().catch(fail);
    if (one && base) return turnTo(one, ear ? heard : going ? since : (began ?? heard));
  },
  read({ read: r }) {
    read = r;
    prepare();
  },
  names({ names: n }) {
    names = n;
  },
};

onmessage = async ({ data }) => {
  try {
    await jobs[data.job](data);
  } catch (e) {
    fail(e);
  }
};
