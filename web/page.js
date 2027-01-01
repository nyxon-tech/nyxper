import { captions, speaks, writes } from "./captions.js";
import { slips } from "./nyxper.js";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const native = new Map([...$("wall").children].map((li) => [li.lang, li.textContent.trim()]));
const english = new Intl.DisplayNames(["en"], { type: "language" });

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
    await new Promise((r) => setTimeout(r, 900));
    await w.animate([{ inlineSize: `${w.offsetWidth}px`, opacity: 1 }, { inlineSize: 0, opacity: 0 }], { duration: 420, easing: "cubic-bezier(.77, 0, .175, 1)" }).finished;
  }
  w.classList.add("gone");
}

const bare = (w) => w.replace(/[^\p{L}\p{M}\p{N}]/gu, "");
/** Only the words that are new or heard differently come in; the ones already there stay where they are. */
function live(p, words, lang) {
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

let ear, node, source, coming, awaited, tick;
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
      live($("now"), words, lang);
      times.push(ms);
      if (times.length > 40) times.shift();
      $("cost").textContent = `${Math.round([...times].sort((a, b) => a - b)[times.length >> 1])} ms of work an update`;
    },
    onearly: ({ early, into }) => {
      if (!$("now").classList.contains("idle")) ($("soon").textContent = early), ($("soon").lang = into);
    },
    onended: ({ id, lang, text }) => {
      hush($("now"));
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
new ResizeObserver(() => document.body.classList.contains("live") && down()).observe(document.querySelector(".speak"));

/** What is on its way, in the place where the words will be. */
function waiting() {
  const [got, of] = [...waits.values()].reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
  $("bar").firstElementChild.style.transform = `scaleX(${of ? got / of : 0})`;
  if (!node || !$("now").classList.contains("idle")) return;
  const much = of ? `, ${Math.round(got / 1e6)} of ${Math.round(of / 1e6)} MB` : "";
  if (coming && (coming === awaited)) hush($("now"), `Getting ${english.of(coming)} ready${much}. You can talk already.`);
  else if (coming) hush($("now"), `That is ${english.of(coming)}. Getting its model${much}. Keep talking, it will catch up.`);
  else if (!$("lines").childElementCount) hush($("now"), known($("hear").value, speaks) ? `Say something in ${english.of($("hear").value)}.` : "Say something, in any language.");
  else hush($("now"));
}

let starting = false;
async function start(make) {
  // a second click while the browser still asks for the microphone would open it twice
  if (starting) return;
  starting = true;
  $("state").hidden = true;
  $("trouble").textContent = "";
  try {
    const it = (source = await make().finally(() => (starting = false)));
    node = {};
    document.body.classList.add("live");
    $("stop").focus();
    $("stop").lastElementChild.textContent = "Stop";
    $("stop").querySelector("use").setAttribute("href", "#square");
    $("level").hidden = false;
    waiting();
    if (!ear) open();
    const from = await ear.listen(it.stream);
    if (source !== it) return;
    meter((node = from));
    it.go?.();
  } catch (e) {
    fail(e);
  }
}

function stop() {
  cancelAnimationFrame(tick);
  source?.end();
  ear?.stop();
  source = undefined;
  $("level").hidden = true;
  $("stop").lastElementChild.textContent = "Talk again";
  $("stop").querySelector("use").setAttribute("href", "#mic");
  if (!coming) hush($("now"));
}

function fail(e) {
  cancelAnimationFrame(tick);
  source?.end();
  ear?.close();
  ear = source = node = coming = undefined;
  waits.clear();
  document.body.classList.remove("live");
  $("state").hidden = false;
  $("state").textContent =
    e.name === "NotAllowedError" ? "The browser did not give the microphone. Allow it in the address bar, then press Start talking again."
    : e.name === "NotFoundError" ? "No microphone was found. Connect one, or play a recording."
    : `It could not go on: ${e.message}`;
}

const microphone = async () => {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  return { stream, end: () => stream.getTracks().forEach((t) => t.stop()) };
};
const recording = (lang) => async () => {
  const ctx = new AudioContext();
  const file = await fetch(`sample-${lang}.mp3`);
  const play = Object.assign(ctx.createBufferSource(), { buffer: await ctx.decodeAudioData(await file.arrayBuffer()) });
  const out = ctx.createMediaStreamDestination();
  play.connect(out);
  play.connect(ctx.destination);
  const it = { stream: out.stream, go: () => play.start(), end: () => ctx.close() };
  play.onended = () => setTimeout(() => source === it && stop(), 600);
  return it;
};

function meter(from) {
  const a = from.context.createAnalyser();
  a.fftSize = 512;
  from.connect(a);
  const b = new Uint8Array(a.frequencyBinCount);
  const bars = [...$("level").children];
  const draw = () => {
    a.getByteFrequencyData(b);
    [6, 3, 1, 4, 9].forEach((k, i) => (bars[i].style.transform = `scaleY(${0.15 + 0.85 * (b[k * 2] / 255) ** 1.5})`));
    tick = requestAnimationFrame(draw);
  };
  if (!still.matches) draw();
}

$("go").onclick = () => start(microphone);
$("stop").onclick = () => (source ? stop() : start(microphone));
$("samples").onclick = ({ target }) => {
  const lang = target.closest("button")?.dataset.say;
  if (lang) start(recording(lang));
};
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

// ---- the subtitles of the photograph: what the engine wrote for the four recordings, at the speed it wrote it

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function replay() {
  const tales = await (await fetch("replay.json")).json();
  const subs = $("subs");
  const [said, read] = subs.children;
  const show = (lang, words, into, other = "") => {
    [said.lang, said.textContent, read.lang, read.textContent] = [lang, words, into, other];
  };
  const { lang, into, clean, other } = tales[0].line;
  if (still.matches) return show(lang, clean, into, other);
  let seen = false;
  new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(subs);
  for (let i = 0; ; i = (i + 1) % tales.length) {
    const { line, live } = tales[i];
    let at = live[0][0] - 200;
    for (const [when, words, early] of live) {
      await pause(when - at);
      while (!seen || document.hidden || document.body.classList.contains("live")) await pause(300);
      at = when;
      show(line.lang, words, line.into, early);
    }
    await pause(500);
    show(line.lang, line.clean, line.into, line.other);
    await pause(3200);
    subs.classList.add("out");
    await pause(260);
    show(line.lang, "", line.into);
    subs.classList.remove("out");
  }
}
replay().catch(() => {});

// ---- the slip: struck out, then gone, the first time it is seen

async function slip(p) {
  const w = p.querySelector("del");
  if (still.matches || w.dataset.busy) return;
  w.dataset.busy = 1;
  w.hidden = false;
  w.style.backgroundSize = "0% .045em";
  await pause(700);
  const rtl = p.dir === "rtl";
  w.style.backgroundPositionX = rtl ? "100%" : "0";
  await w.animate([{ backgroundSize: "0% .045em" }, { backgroundSize: "100% .045em" }], { duration: 420, easing: "cubic-bezier(.77, 0, .175, 1)", fill: "forwards" }).finished;
  await pause(900);
  if (getComputedStyle(w).display === "inline-block") {
    w.style.overflow = "clip";
    await w.animate([{ inlineSize: `${w.offsetWidth}px`, opacity: 1 }, { inlineSize: 0, opacity: 0 }], { duration: 560, easing: "cubic-bezier(.77, 0, .175, 1)" }).finished;
  } else await w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240 }).finished;
  w.hidden = true;
  delete w.dataset.busy;
}
for (const p of document.querySelectorAll(".huge")) {
  new IntersectionObserver(([e], me) => e.isIntersecting && (me.disconnect(), slip(p)), { threshold: 1, rootMargin: "0px 0px -20%" }).observe(p);
}
$("again").onclick = () => document.querySelectorAll(".huge").forEach(slip);

// the page itself opens without a network too; worker.js keeps the models
navigator.serviceWorker?.register("sw.js").catch(() => {});
