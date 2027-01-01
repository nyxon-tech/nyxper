// Choosing one of many: the look and the habits of Nasim's select and search picker (NYXON's own UI library, made for
// React), in the browser's own parts. On a phone it is a sheet from below.

/** What is typed on a Persian, an Arabic or an accented keyboard finds the same row. */
const plain = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").replace(/ي/g, "ی").replace(/ك/g, "ک").toLowerCase().trim();
const make = (tag, set, ...inside) => {
  const e = Object.assign(document.createElement(tag), set);
  e.append(...inside);
  return e;
};
let made = 0;

/** Puts an open popover next to its button, where there is more room. */
export function beside(box, button) {
  const b = button.getBoundingClientRect(), above = b.top > innerHeight - b.bottom, room = Math.max(b.top, innerHeight - b.bottom) - 20;
  box.style.setProperty("--room", `${room}px`);
  box.style.setProperty("--x", `${Math.max(12, Math.min(b.left, innerWidth - box.offsetWidth - 12))}px`);
  Object.assign(box.style, above ? { top: "auto", bottom: `${innerHeight - b.top + 8}px` } : { top: `${b.bottom + 8}px`, bottom: "auto" });
  box.style.transformOrigin = above ? "1.5rem 100%" : "1.5rem 0";
}
/** A popover of this button: it opens, closes and is placed. */
export function pops(button, box, opened) {
  box.popover = "auto";
  button.setAttribute("aria-expanded", "false");
  // a press on the button of an open popover closes it, before the click would open it again
  let was = false;
  button.addEventListener("pointerdown", () => (was = box.matches(":popover-open")));
  button.addEventListener("click", () => {
    if (!was) box.showPopover(), beside(box, button);
    was = false;
  });
  box.addEventListener("toggle", ({ newState }) => button.setAttribute("aria-expanded", String(newState === "open")));
  box.addEventListener("beforetoggle", ({ newState }) => newState === "open" && opened?.());
  addEventListener("resize", () => box.matches(":popover-open") && box.hidePopover());
}

/**
 * groups(): [{ title, rows: [{ id, name, lang, more, end }] }], asked each time it opens; `picked()` is the id chosen now.
 * `name` is in its own language, `more` the same in the reader's, `end` a few words at the end of the row.
 */
export function menu(button, { label, groups, picked, pick }) {
  const id = `menu${++made}`;
  const input = make("input", { type: "text", autocomplete: "off", spellcheck: false, placeholder: "Search" });
  const list = make("div", { id: `${id}-list`, className: "rows", role: "listbox", ariaLabel: label });
  const none = make("p", { className: "none", hidden: true, textContent: "No language has that name here." });
  const find = make("label", { className: "find", innerHTML: '<svg class="i" aria-hidden="true"><use href="#search-icon"/></svg>' }, input);
  const box = make("div", { id, className: "menu" }, find, list, none);
  for (const [k, v] of Object.entries({ role: "combobox", "aria-label": `Search: ${label}`, "aria-controls": `${id}-list`, "aria-expanded": "true", "aria-autocomplete": "list" })) input.setAttribute(k, v);
  button.setAttribute("aria-haspopup", "listbox");
  document.body.append(box);

  let at;
  const shown = () => [...list.querySelectorAll("[role=option]")].filter((o) => !o.hidden);
  const go = (o, move = true) => {
    at?.classList.remove("at");
    at = o;
    at?.classList.add("at");
    at ? input.setAttribute("aria-activedescendant", at.id) : input.removeAttribute("aria-activedescendant");
    if (move) at?.scrollIntoView({ block: "nearest" });
  };
  const take = (o) => {
    box.hidePopover();
    button.focus();
    pick(o.dataset.id);
  };
  pops(button, box, () => {
    const now = picked();
    input.value = "";
    none.hidden = true;
    list.replaceChildren(
      ...groups().map(({ title, rows }) => {
        const all = rows.map(({ id: key, name, lang = "", more = "", end = "" }) => {
          const o = make("div", { id: `${id}-${title ?? ""}-${key}`.replaceAll(" ", ""), role: "option", ariaSelected: String(key === now) }, make("span", { className: "own", lang, dir: "auto", textContent: name }), make("span", { className: "also", textContent: more === name ? "" : more }), make("span", { className: "end", textContent: end }));
          o.dataset.id = key;
          o.dataset.find = plain(`${name} ${more}`);
          return o;
        });
        const g = make("div", { role: "group" }, ...all);
        if (title) g.prepend(make("p", { className: "title", textContent: title })), g.setAttribute("aria-label", title);
        return g;
      }),
    );
    go(list.querySelector("[aria-selected=true]") ?? shown()[0]);
    // on a phone the keyboard would cover the list before anybody asked for it
    if (matchMedia("(hover: hover)").matches) requestAnimationFrame(() => input.focus());
  });
  input.oninput = () => {
    const t = plain(input.value), seen = new Set();
    for (const o of list.querySelectorAll("[role=option]")) {
      // while searching a language is one row, not one in every group
      o.hidden = !o.dataset.find.includes(t) || (!!t && seen.has(o.dataset.id));
      if (!o.hidden) seen.add(o.dataset.id);
    }
    for (const g of list.children) g.hidden = ![...g.querySelectorAll("[role=option]")].some((o) => !o.hidden);
    none.hidden = !!seen.size;
    go(shown().sort((a, b) => b.dataset.find.startsWith(t) - a.dataset.find.startsWith(t))[0]);
  };
  input.onkeydown = (e) => {
    const all = shown(), i = all.indexOf(at);
    if (e.key === "ArrowDown") go(all[(i + 1) % all.length]);
    else if (e.key === "ArrowUp") go(all.at(i - 1));
    else if (e.key === "Enter") at && take(at);
    else if (e.key === "Tab") box.hidePopover();
    else return;
    if (e.key !== "Tab") e.preventDefault();
  };
  list.onclick = (e) => e.target.closest("[role=option]") && take(e.target.closest("[role=option]"));
  list.onpointermove = (e) => e.pointerType === "mouse" && e.target.closest("[role=option]") && go(e.target.closest("[role=option]"), false);
}
