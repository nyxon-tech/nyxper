// node tools/plurals.mjs: what the half-space of a Persian plural must do, and must leave alone.
import { strictEqual } from "node:assert";
import { halfSpaces } from "../web/nyxper.js";
for (const right of ["شرکت‌های بزرگ،", "کتاب‌ها.", "راه‌ها و بچه‌ها", "درس‌هایش", "لحظه‌ای", "مجموعه‌ای از داستان‌هایی"]) {
  strictEqual(halfSpaces(right.replaceAll("\u200c", "")), right);
  strictEqual(halfSpaces(right), right);
}
strictEqual(halfSpaces("شکل‌گیریهای"), "شکل‌گیری‌های");
for (const w of "نهایی نیمه‌نهایی منتها تنهایی انتهای آنها اینها بهای گرانبها اجاره‌بها الهام اتهام سهام ابهام شبهات بی‌نهایت اشتها شانگهای مسیرها".split(" "))
  strictEqual(halfSpaces(w), w);
console.log("plurals: ok");
