import { captions, kept, needs, speaks, writes } from "./captions.js";
import { menu, pops } from "./menu.js";
import { slips } from "./nyxper.js";
import { BANDS, cloth, plates } from "./scene.js";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const native = new Map([...$("wall").children].map((li) => [li.lang, li.textContent.trim()]));
const english = new Intl.DisplayNames(["en"], { type: "language" });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- the cloth behind the words: whoever is heard moves it, in the colours of their language

const silk = cloth($("cloth"));
const wear = (lang) => silk.wear(lang, /^(ar|fa|ur|he|ckb)$/.test(lang));

// ---- the choices, remembered

const known = (l, list) => (list.includes(l) ? l : undefined);
const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
/** Spoken where this computer's clock is set to: a browser in English says little about its owner. */
const local = speaks.filter((l) => {
  const place = new Intl.Locale(l).maximize();
  return (place.getTimeZones?.() ?? place.timeZones ?? []).includes(timeZone);
});
const mine = navigator.languages.map((l) => l.split("-")[0]);
/** The languages this person probably speaks, the surest first. */
const likely = () => [...new Set([localStorage.nyxperLast, ...local, ...mine])].filter((l) => speaks.includes(l));
/** What is spoken: a language, "auto", or nothing while nobody was asked. */
let speak = known(localStorage.nyxperHear, ["auto", ...speaks]);
/** What to translate to. Who reads the language they speak reads English. */
let into = known(localStorage.nyxperRead, ["none", ...writes]);
const reads = () => into ?? [...mine, "en"].find((l) => l !== speak && writes.includes(l)) ?? "none";

$("names").value = localStorage.nyxperNames ?? "";
const names = () => $("names").value.split(/[,،;؛\n]/).map((n) => n.trim()).filter(Boolean);

// ---- a line of the transcript, and the words that may still change

function row(list, { id, lang, raw, clean, into, other, again }) {
  let li = [...list.children].find((x) => x.id === `at${id}`);
  if (!li) {
    li = document.createElement("li");
    li.id = `at${id}`;
    li.innerHTML = '<p dir="auto"></p><p dir="auto"></p>';
    list.append(li);
  }
  const [said, read] = li.children;
  li.className = clean === undefined ? "waits" : "";
  said.lang = lang;
  if (li.dataset.raw !== `${raw}|${clean}`) {
    const before = again && said.textContent.split(/\s+/);
    li.dataset.raw = `${raw}|${clean}`;
    said.textContent = "";
    for (const { word, kept } of !before && (clean ?? raw) === raw ? [{ word: raw, kept: true }] : slips(raw, clean ?? raw)) {
      const w = document.createElement(kept ? "span" : "del");
      w.textContent = `${word} `;
      // misheard at first, understood now
      if (before && !before.includes(word)) w.className = "clear";
      said.append(w);
      if (!kept) fold(w);
    }
  }
  read.textContent = other ?? "";
  if (into) read.lang = into;
}

/** A word taken back is seen for a moment, struck, then folds away. */
async function fold(w) {
  if (!still.matches && !document.body.classList.contains("all")) {
    await pause(900);
    await w.animate([{ inlineSize: `${w.offsetWidth}px`, opacity: 1 }, { inlineSize: 0, opacity: 0 }], { duration: 420, easing: "cubic-bezier(.77, 0, .175, 1)" }).finished;
  }
  w.classList.add("gone");
}

const bare = (w) => w.replace(/[^\p{L}\p{M}\p{N}]/gu, "");
/** Only the words that are new or heard differently come in; the ones already there stay where they are. */
function write(p, words, lang) {
  const spaced = !/^(ja|zh|yue|th|lo|km|my)$/.test(lang);
  const all = spaced ? words.split(/(?<=\s)/) : [...words];
  p.lang = lang;
  p.classList.remove("idle");
  let line = p.firstElementChild;
  if (!line?.matches(".words")) {
    p.innerHTML = '<span class="words"></span>';
    line = p.firstElementChild;
  }
  all.forEach((w, i) => {
    const s = line.children[i];
    if (s?.textContent === w) return;
    // a comma more is not another word
    if (s && bare(s.textContent) === bare(w)) return void (s.textContent = w);
    const it = Object.assign(document.createElement("span"), { textContent: w });
    s ? s.replaceWith(it) : line.append(it);
  });
  while (line.children.length > all.length) line.lastElementChild.remove();
}
const hush = (p, text = "") => ((p.textContent = text), (p.lang = "en"), p.classList.add("idle"));

// ---- listening

let ear, source, coming, found, heardAt = 0;
const times = [];
/** What of every file is here: its bytes, by its name. */
const got = new Map();
kept().then((all) => all.forEach((f) => got.set(f, Infinity)));
const here = (files) => files.reduce((a, [f, size]) => a + Math.min(got.get(f) ?? 0, size), 0);
const size = (files) => files.reduce((a, [, n]) => a + n, 0);

/** What the card shows: "ask" which language, "get" what it needs, or "talk". */
function show(step) {
  if (document.body.dataset.step === step) return;
  document.body.dataset.step = step;
  if (step === "ask") $("which").focus({ preventScroll: true });
}

function open() {
  const first = speak === "auto" ? known(localStorage.nyxperLast, speaks) : undefined;
  const me = (ear = captions({
    hear: speak,
    first,
    likely: likely(),
    read: reads(),
    names: names(),
    onwords: ({ words, lang, ms }) => {
      write($("now"), words, lang);
      times.push(ms);
      if (times.length > 40) times.shift();
      $("cost").textContent = `${Math.round([...times].sort((a, b) => a - b)[times.length >> 1])} ms of work for each update`;
    },
    onearly: ({ early, into }) => {
      if (!$("now").classList.contains("idle")) write($("soon"), early, into);
    },
    onended: ({ id, lang, text }) => {
      $("soon").textContent = "";
      if (text) row($("lines"), { id, lang, raw: text });
      quiet();
      down();
    },
    online: (line) => {
      if (line.raw) row($("lines"), line);
      else $(`at${line.id}`)?.remove();
      if (!line.again) down();
    },
    onlang: (lang, ready) => {
      coming = ready ? undefined : lang;
      found = lang;
      if (ready) localStorage.nyxperLast = lang;
      wear(lang);
      begin();
      paint();
    },
    onloading: ({ file, got: n, of }) => {
      // what was kept from before is not speed
      if (n - (got.get(file) ?? 0) > 3e6) begin();
      got.set(file, Math.max(n, got.get(file) ?? 0));
      // the translation comes while somebody is already talking
      if (!file.endsWith(".gz") && of > 2e6) $("way").textContent = n < of ? `Translation ${Math.round((100 * n) / of)} %` : "";
      paint();
    },
    // only a translation or a language that did not come: what is heard goes on
    onerror: (e) => {
      if (ear !== me || !up) return;
      coming = undefined;
      $("trouble").textContent = `Something did not arrive (${e.message}). Check your connection; the rest goes on.`;
      paint();
    },
  }));
  coming = speak === "auto" ? undefined : speak;
  found = first;
  up = false;
  begin();
  return me;
}

/** Follows what is said, unless somebody went up to read. */
const down = () => innerHeight + scrollY > document.body.scrollHeight - 400 && scrollTo({ top: document.body.scrollHeight, behavior: still.matches ? "auto" : "smooth" });
new ResizeObserver(() => document.body.classList.contains("live") && down()).observe(document.querySelector(".stage"));

/** Can it hear yet? */
let up = false;
/** How much was here in the last seconds, to say how long a download takes: a line may be fast now and slow later. */
let steps = [];
const begin = () => (steps = []);
const files = () => needs(coming ?? found ?? speak);
const inTime = (s) => (s < 55 ? `about ${Math.max(5, Math.ceil(s / 5) * 5)} seconds left` : s < 90 ? "about a minute left" : `about ${Math.round(s / 60)} minutes left`);

/** The card, as things are now. */
function paint() {
  labels();
  if (!source) return;
  const all = files(), done = here(all), of = size(all);
  if ((!up || coming) && done < of) {
    const now = performance.now();
    if (!steps.length || now - steps.at(-1).now > 900) steps = [...steps.slice(-19), { now, done }];
    const seconds = (now - steps[0].now) / 1000, came = done - steps[0].done;
    const l = coming ?? found;
    $("getting").textContent = !l ? "Getting ready to listen" : speak === "auto" && up ? `That sounds like ${english.of(l)}. Getting it ready` : `Getting ${english.of(l)} ready`;
    $("bar").value = done / of;
    $("got").textContent = `${Math.floor(done / 1e6)} of ${Math.ceil(of / 1e6)} MB`;
    // the first seconds of a line are its slowest: a guess from them would frighten
    $("left").textContent = seconds > 4 && done > 1e6 && came > 0 ? inTime(((of - done) * seconds) / came) : "";
    $("once").textContent = up ? "What you say meanwhile is written when it is here." : "Only this first time. After that it opens at once, even without internet.";
    return show("get");
  }
  show("talk");
  if (!$("now").classList.contains("idle")) return;
  if (!up || coming) hush($("now"), "One moment…");
  else quiet();
}

/** What is said while nobody speaks. */
function quiet() {
  const l = found && english.of(found);
  const said = $("lines").childElementCount;
  hush($("now"), !source ? (said ? "Stopped. What was said stays here until you close this page." : "Stopped.")
    : said ? "Listening…"
    : performance.now() - heardAt > 7000 ? "I hear nothing yet. If you are talking, check that the right microphone is on."
    : speak !== "auto" ? `Ready. Say something in ${l}.`
    : l ? `Ready. Say something in ${l}, or in any other language.` : "Ready. Say a few words in any language.");
}
setInterval(() => source && paint(), 1000);

let starting = false;
async function start() {
  // a second click while the browser still asks for the microphone would open it twice
  if (starting) return;
  $("state").hidden = true;
  $("trouble").textContent = "";
  hold();
  document.body.classList.add("live");
  if (!speak) return chips(), labels(), show("ask");
  starting = true;
  let it;
  try {
    it = source = await microphone().finally(() => (starting = false));
  } catch (e) {
    return fail(e);
  }
  $("stop").lastElementChild.textContent = "Stop";
  $("stop").querySelector("use").setAttribute("href", "#square-icon");
  hush($("now"));
  const me = ear ?? open();
  paint();
  $("stop").focus({ preventScroll: true });
  try {
    // what is said before it can hear is not for it: whoever waits talks to others
    await me.ready;
    if (source !== it || ear !== me) return;
    [up, heardAt] = [true, performance.now()];
    meter(await me.listen(it.stream));
    paint();
  } catch (e) {
    if (ear !== me) return;
    stop();
    me.close();
    ear = undefined;
    hush($("now"));
    console.warn(e);
    $("stop").lastElementChild.textContent = "Try again";
    $("trouble").textContent = `${found ? english.of(found) : "What it needs"} did not arrive. Check your connection, then try again. What came already is kept.`;
  }
}

function stop() {
  silk.hear();
  source?.end();
  if (up) ear?.stop();
  source = undefined;
  $("stop").lastElementChild.textContent = "Talk again";
  $("stop").querySelector("use").setAttribute("href", "#mic-icon");
  show("talk");
  quiet();
}

/** The browser gave no microphone. */
function fail(e) {
  document.body.classList.remove("live");
  delete document.body.dataset.step;
  $("state").hidden = false;
  $("state").textContent =
    e.name === "NotAllowedError" ? "The browser did not give the microphone. Allow it in the address bar, then press Start talking again."
    : e.name === "NotFoundError" ? "No microphone was found. Connect one, or play one of the recordings."
    : `It could not go on: ${e.message}`;
  tell(playing).catch(hold);
}

const microphone = async () => {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  return { stream, end: () => stream.getTracks().forEach((t) => t.stop()) };
};
/** The loudness of what the microphone hears, band by band, for the cloth. */
function meter(from) {
  const a = Object.assign(from.context.createAnalyser(), { fftSize: 1024, minDecibels: -85, maxDecibels: -25, smoothingTimeConstant: 0.5 });
  from.connect(a);
  const all = new Uint8Array(a.frequencyBinCount), width = from.context.sampleRate / a.fftSize;
  // from 90 Hz to 7.2 kHz, each band as much wider than the one before as the ear hears it
  const edge = Array.from({ length: BANDS + 1 }, (_, i) => Math.round((90 * 80 ** (i / BANDS)) / width));
  const wave = new Uint8Array(a.fftSize);
  clearInterval(meter.every);
  meter.every = setInterval(() => {
    a.getByteTimeDomainData(wave);
    if (wave.some((v) => Math.abs(v - 128) > 2)) heardAt = performance.now();
  }, 250);
  silk.hear(() => {
    a.getByteFrequencyData(all);
    return edge.slice(1).map((to, i) => {
      const some = all.subarray(edge[i], Math.max(to, edge[i] + 1));
      return some.reduce((x, y) => x + y, 0) / some.length / 255;
    });
  });
}

$("go").onclick = start;
$("stop").onclick = () => (source ? stop() : start());

// ---- choosing

const megabytes = (l) => (here(needs(l)) >= size(needs(l)) ? "On this device" : `${Math.round(size(needs(l)) / 1e6)} MB`);
const language = (l, end) => ({ id: l, name: native.get(l), lang: l, more: english.of(l), end });
const sorted = (list) => [...list].sort((a, b) => english.of(a).localeCompare(english.of(b)));
function choose(l) {
  localStorage.nyxperHear = speak = l;
  if (!source) return start();
  // the one that is heard now goes on until the other is here
  if (l !== "auto") [coming, found] = [l === found ? undefined : l, l];
  begin();
  $("trouble").textContent = "";
  ear.hear(l);
  ear.read(reads());
  paint();
}
/** The first question: a few languages this person may speak, and the way to all of them. */
function chips() {
  $("likely").replaceChildren(
    ...[...new Set([...likely(), "en", "es", "ar", "de"])].slice(0, 4).map((l) => {
      const b = document.createElement("button");
      b.innerHTML = "<b></b><span></span>";
      b.firstChild.textContent = native.get(l);
      b.firstChild.lang = l;
      b.lastChild.textContent = l === "en" ? megabytes(l) : `${english.of(l)}, ${megabytes(l).replace("On", "on")}`;
      b.onclick = () => choose(l);
      return b;
    }),
  );
}
const everything = () => [
  { rows: [{ id: "auto", name: "Detect it for me", more: "from the first words" }] },
  { title: "Probably yours", rows: likely().slice(0, 4).map((l) => language(l, megabytes(l))) },
  { title: "All languages", rows: sorted(speaks).map((l) => language(l, megabytes(l))) },
];
for (const b of ["others", "hear"]) menu($(b), { label: "the language you speak", groups: everything, picked: () => speak, pick: choose });
$("auto").onclick = () => choose("auto");
menu($("read"), {
  label: "the language to translate to",
  groups: () => [
    { rows: [{ id: "none", name: "Do not translate" }] },
    { title: "Probably yours", rows: [...new Set(["en", ...likely()])].filter((l) => writes.includes(l)).slice(0, 4).map((l) => language(l)) },
    { title: "All languages", rows: sorted(writes).map((l) => language(l)) },
  ],
  picked: reads,
  pick(l) {
    localStorage.nyxperRead = into = l;
    ear?.read(l);
    paint();
  },
});
pops($("extra"), $("settings"));
function labels() {
  $("hear").children[0].textContent = speak !== "auto" ? "I speak" : found ? "I hear" : "Detecting";
  $("hear").children[1].textContent = speak !== "auto" ? (native.get(speak) ?? "choose") : found ? native.get(found) : "language";
  const none = $("read").toggleAttribute("data-none", reads() === "none");
  $("read").children[0].textContent = none ? "" : "Translate to";
  $("read").children[1].textContent = none ? "No translation" : native.get(reads());
}
$("names").onchange = (e) => {
  localStorage.nyxperNames = e.target.value;
  ear?.names(names());
};
$("all").onchange = (e) => document.body.classList.toggle("all", e.target.checked);
$("copy").onclick = async () => {
  await navigator.clipboard.writeText(document.querySelector("pre").textContent);
  $("copy").classList.add("done");
  setTimeout(() => $("copy").classList.remove("done"), 1600);
};
// ---- the recordings: what the engine wrote for each, at the moments it wrote it

const tales = fetch("replay.json").then((r) => r.json());
const sounds = new Map();
let run = 0, voice, playing = "fa";

/** Stops the recording, and what was still to come of it. */
function hold() {
  run++;
  voice?.pause();
  voice = undefined;
  silk.hear();
  mark();
}
function mark() {
  for (const b of $("pick").querySelectorAll("button")) {
    const on = b.dataset.say === playing;
    b.setAttribute("aria-pressed", on);
    if (on) Object.assign($("pick").firstElementChild.style, { inlineSize: `${b.offsetWidth}px`, transform: `translateX(${b.offsetLeft}px)` });
  }
  for (const li of $("wall").children) li.classList.toggle("on", li.lang === playing);
  $("play").querySelector("use").setAttribute("href", voice ? "#square-icon" : "#play-icon");
  $("play").setAttribute("aria-label", voice ? "Stop" : "Play this recording");
}
async function tell(lang, aloud) {
  hold();
  const me = run, left = () => me !== run, box = $("tale");
  playing = lang;
  if (aloud) {
    // made in the click itself, or the browser does not let it sound
    voice = new Audio();
    mark();
    if (!sounds.has(lang)) sounds.set(lang, await fetch(`sample-${lang}.mp3`).then((r) => r.blob()).then(URL.createObjectURL));
    if (left()) return;
    voice.src = sounds.get(lang);
  }
  const all = await tales, { line, live, from, dur, bands } = all.find((t) => t.line.lang === lang);
  if ($("said").textContent && !still.matches) {
    box.classList.add("out");
    await pause(240);
  }
  if (left()) return;
  mark();
  wear(lang);
  $("said").textContent = $("other").textContent = "";
  box.classList.remove("out");
  const end = () => (write($("said"), line.clean, line.lang), write($("other"), line.other, line.into));
  if (still.matches && !aloud) return end();

  // every recording begins with a silence; it is not shown
  const zero = performance.now() - from * 1000;
  if (voice) {
    voice.currentTime = from;
    await voice.play();
    if (left()) return;
  }
  const now = voice ? () => voice.currentTime : () => (performance.now() - zero) / 1000;
  const loud = Uint8Array.from(atob(bands), (c) => c.charCodeAt(0));
  silk.hear(() => Array.from(loud.subarray(Math.floor(now() * 40) * BANDS, Math.floor(now() * 40 + 1) * BANDS), (v) => v / 255));
  for (const [when, words, early] of live) {
    while (!left() && now() * 1000 < when && !voice?.ended) await pause(Math.min(200, Math.max(8, when - now() * 1000)));
    if (left()) return;
    write($("said"), words, line.lang);
    if (early) write($("other"), early, line.into);
  }
  await pause(500);
  if (left()) return;
  end();
  await pause(Math.max(0, dur - now()) * 1000);
  if (left()) return;
  voice = undefined;
  silk.hear();
  mark();
  if (still.matches) return;
  await pause(3400);
  while (!left() && (document.hidden || scrollY > innerHeight)) await pause(400);
  if (!left()) tell(all[(all.findIndex((t) => t.line.lang === lang) + 1) % all.length].line.lang);
}
const tellAloud = (lang) => tell(lang, true).catch(hold);
$("pick").onclick = ({ target }) => target.dataset.say && tellAloud(target.dataset.say);
$("play").onclick = () => (voice ? hold() : tellAloud(playing));
document.fonts.ready.then(() => document.body.classList.contains("live") || tell("fa"));
addEventListener("resize", mark);

// ---- the slip: struck out, then gone, the first time it is seen

async function slip(w) {
  for (const a of w.getAnimations()) a.cancel();
  w.hidden = false;
  await pause(600);
  await w.animate([{ backgroundSize: "0% 1.5px" }, { backgroundSize: "100% 1.5px" }], { duration: 420, easing: "cubic-bezier(.77, 0, .175, 1)", fill: "forwards" }).finished;
  await pause(900);
  if (getComputedStyle(w).display === "inline-block") await w.animate([{ inlineSize: `${w.offsetWidth}px`, opacity: 1 }, { inlineSize: 0, opacity: 0 }], { duration: 560, easing: "cubic-bezier(.77, 0, .175, 1)" }).finished;
  else await w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240 }).finished;
  w.hidden = true;
}
const slipped = $("slips").querySelectorAll("del");
$("again").hidden = still.matches;
$("again").onclick = async () => {
  $("again").disabled = true;
  await Promise.all([...slipped].map(slip));
  $("again").disabled = false;
};
if (!still.matches) new IntersectionObserver(([e], me) => e.isIntersecting && (me.disconnect(), $("again").click()), { threshold: 0.6 }).observe($("slips").querySelector(".panel"));

// ---- the model: its picture is fetched when somebody comes near it

new IntersectionObserver(async ([e], me) => {
  if (!e.isIntersecting) return;
  me.disconnect();
  const picture = Object.assign(new Image(), { src: "weights.webp" });
  await picture.decode();
  plates($("plates"), picture);
}, { rootMargin: "600px" }).observe($("plates"));

// the page itself opens without a network too; worker.js keeps the models
navigator.serviceWorker?.register("sw.js").catch(() => {});
