import { captions, speaks, writes } from "./captions.js";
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

// ---- the two choices, remembered

const known = (l, list) => (list.includes(l) ? l : undefined);
const mine = navigator.languages.map((l) => l.split("-")[0]);
const option = (l) => new Option(native.get(l), l);
const sorted = (list) => [...list].sort((a, b) => english.of(a).localeCompare(english.of(b)));
$("hear").append(...sorted(speaks).map(option));
$("read").append(...sorted(writes).map(option));
$("hear").value = known(localStorage.nyxperHear, speaks) ?? "auto";
$("read").value = known(localStorage.nyxperRead, writes) ?? known(mine[0], writes) ?? "en";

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

let ear, node, source, coming, awaited;
const quiet = () => hush($("now"), source ? "" : "Stopped. What was said stays here until you close this page.");
const waits = new Map();
const times = [];

function open() {
  const one = known($("hear").value, speaks);
  awaited = one ?? known(localStorage.nyxperLast, speaks);
  ear = captions({
    hear: one ?? "auto",
    first: awaited,
    likely: [localStorage.nyxperLast, ...mine],
    read: $("read").value,
    names: names(),
    onwords: ({ words, lang, ms }) => {
      write($("now"), words, lang);
      times.push(ms);
      if (times.length > 40) times.shift();
      $("cost").textContent = `${Math.round([...times].sort((a, b) => a - b)[times.length >> 1])} ms of work an update`;
    },
    onearly: ({ early, into }) => {
      if (!$("now").classList.contains("idle")) write($("soon"), early, into);
    },
    onended: ({ id, lang, text }) => {
      quiet();
      $("soon").textContent = "";
      if (text) (row($("lines"), { id, lang, raw: text }), down());
    },
    online: (line) => {
      if (line.raw) row($("lines"), line);
      else $(`at${line.id}`)?.remove();
      if (!line.again) down();
    },
    onlang: (lang, ready) => {
      coming = ready ? undefined : lang;
      if (ready) $("trouble").textContent = "";
      if (ready) [localStorage.nyxperLast, awaited] = [lang];
      wear(lang);
      waiting();
    },
    onloading: ({ name, got, of }) => {
      got < of ? waits.set(name, [got, of]) : waits.delete(name);
      waiting();
    },
    // only a translation or a language that did not come: what is heard goes on
    onerror: (e) => {
      coming = undefined;
      waits.clear();
      waiting();
      $("trouble").textContent = `A model did not arrive (${e.message}). Check your connection; the rest goes on.`;
    },
  });
}

/** Follows what is said, unless somebody went up to read. */
const down = () => innerHeight + scrollY > document.body.scrollHeight - 400 && scrollTo({ top: document.body.scrollHeight, behavior: still.matches ? "auto" : "smooth" });
new ResizeObserver(() => document.body.classList.contains("live") && down()).observe(document.querySelector(".stage"));

/** What is on its way, in the place where the words will be. */
function waiting() {
  const [got, of] = [...waits.values()].reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
  $("bar").firstElementChild.style.transform = `scaleX(${of ? got / of : 0})`;
  if (!node || !$("now").classList.contains("idle")) return;
  const much = of ? `, ${Math.round(got / 1e6)} of ${Math.round(of / 1e6)} MB` : "";
  if (coming && (coming === awaited)) hush($("now"), `Getting ${english.of(coming)} ready${much}. You can talk already.`);
  else if (coming) hush($("now"), `That is ${english.of(coming)}. Getting its model${much}. Keep talking, it will catch up.`);
  else if (!$("lines").childElementCount) hush($("now"), known($("hear").value, speaks) ? `Say something in ${english.of($("hear").value)}.` : "Say something, in any language.");
  else quiet();
}

let starting = false;
async function start(make) {
  // a second click while the browser still asks for the microphone would open it twice
  if (starting) return;
  starting = true;
  $("state").hidden = true;
  $("trouble").textContent = "";
  hold();
  try {
    const it = (source = await make().finally(() => (starting = false)));
    node = {};
    document.body.classList.add("live");
    $("stop").focus();
    $("stop").lastElementChild.textContent = "Stop";
    $("stop").querySelector("use").setAttribute("href", "#square-icon");
    waiting();
    if (!ear) open();
    const from = await ear.listen(it.stream);
    if (source !== it) return;
    meter((node = from));
  } catch (e) {
    fail(e);
  }
}

function stop() {
  silk.hear();
  source?.end();
  ear?.stop();
  source = undefined;
  $("stop").lastElementChild.textContent = "Talk again";
  $("stop").querySelector("use").setAttribute("href", "#mic-icon");
  if (!coming) quiet();
}

function fail(e) {
  silk.hear();
  source?.end();
  ear?.close();
  ear = source = node = coming = undefined;
  waits.clear();
  document.body.classList.remove("live");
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
  silk.hear(() => {
    a.getByteFrequencyData(all);
    return edge.slice(1).map((to, i) => {
      const some = all.subarray(edge[i], Math.max(to, edge[i] + 1));
      return some.reduce((x, y) => x + y, 0) / some.length / 255;
    });
  });
}

$("go").onclick = () => start(microphone);
$("stop").onclick = () => (source ? stop() : start(microphone));
$("copy").onclick = async () => {
  await navigator.clipboard.writeText(document.querySelector("pre").textContent);
  $("copy").classList.add("done");
  setTimeout(() => $("copy").classList.remove("done"), 1600);
};
$("hear").onchange = (e) => {
  localStorage.nyxperHear = awaited = e.target.value;
  ear?.hear(e.target.value);
};
$("read").onchange = (e) => {
  localStorage.nyxperRead = e.target.value;
  ear?.read(e.target.value);
};
$("names").onchange = (e) => {
  localStorage.nyxperNames = e.target.value;
  ear?.names(names());
};
$("all").onchange = (e) => document.body.classList.toggle("all", e.target.checked);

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
