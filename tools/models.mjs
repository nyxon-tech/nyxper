// node tools/models.mjs [LANGUAGE | FROM-TO]... : models for the command line into models/, each checked against its hash.
// "fa" brings Telegram's speech pack for Persian, "fa-en" Mozilla's translation model and its vocabulary.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as shelf from "../web/shelf.js";

mkdirSync("models", { recursive: true });
async function bring(url, [path, size, hash], name = path.replace(/\.gz$/, "")) {
  const to = `models/${name}`;
  if (existsSync(to)) return console.log(to);
  const parts = url === shelf.words ? Array.from({ length: Math.ceil(size / shelf.part) }, (_, i) => `${path}.${i}`) : [path];
  const all = [];
  for (const p of parts) {
    const r = await fetch(url + p);
    if (!r.ok) throw new Error(`${url + p} answered ${r.status}`);
    all.push(Buffer.from(await r.arrayBuffer()));
  }
  const b = Buffer.concat(all);
  if (createHash("sha256").update(b).digest("hex") !== hash) throw new Error(`${path} did not arrive whole`);
  writeFileSync(to, path.endsWith(".gz") ? gunzipSync(b) : b);
  console.log(to);
}

await bring(shelf.speech, shelf.vad);
await bring(shelf.speech, shelf.ask);
for (const what of process.argv.slice(2)) {
  if (shelf.hears[what]) {
    const [pack] = shelf.hears[what];
    await bring(shelf.speech, [`${pack}.tzf.gz`, ...shelf.packs[pack]]);
  } else if (shelf.tongues[what]) {
    const [model, from, into] = shelf.tongues[what];
    await bring(shelf.words, model, `${what}.bin`);
    await bring(shelf.words, from, `${what}.spm`);
    if (into) await bring(shelf.words, into, `${what}.into.spm`);
  } else console.error(`no model for ${what}; languages: ${Object.keys(shelf.hears).join(" ")}`);
}
