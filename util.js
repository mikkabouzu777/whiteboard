// 小さな道具と、画面の部品。文字は必ず textContent で入れる（ほかの人が書いた文字を、命令として動かさない）。
export const $ = (s, root = document) => root.querySelector(s);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/** 長すぎる文字を切る。絵文字の真ん中では切らない。 */
export const cut = (s, n) => s.length > n ? s.slice(0, n).replace(/[\uD800-\uDBFF]$/, "") : s;
export const uid = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(36).padStart(2, "0")).join("").slice(0, 12);
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split(".");
  const el = document.createElement(name || "div");
  if (cls.length) el.className = cls.join(" ");
  if (name === "button") el.type = "button";
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "style") Object.assign(el.style, v);
    else if (k === "vars") for (const [n, x] of Object.entries(v)) el.style.setProperty(n, x);
    else if (k in el && k !== "list" && k !== "form" && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false));
  return el;
}

const P = {
  select: '<path d="M5 3.2 15.8 9l-4.7 1.5L9 15.2z"/>',
  hand: '<path d="M6.2 10.2V5.4a1.2 1.2 0 0 1 2.4 0v3.4V4a1.2 1.2 0 0 1 2.4 0v4.8V4.9a1.2 1.2 0 0 1 2.4 0v4.6V6.8a1.2 1.2 0 0 1 2.4 0v5.4c0 3-2 5.3-4.9 5.3-2.4 0-3.6-1-4.7-2.9l-2.2-3.7c-.7-1.2.9-2.3 1.9-1.3z"/>',
  sticky: '<path d="M3.5 5a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 16.5 5v7l-4.5 4.5H5A1.5 1.5 0 0 1 3.5 15z"/><path d="M16.5 12H13a1 1 0 0 0-1 1v3.5"/>',
  text: '<path d="M4.5 6V4.2h11V6M10 4.2v11.6M7.8 15.8h4.4"/>',
  shape: '<rect x="3" y="7.5" width="9.5" height="9.5" rx="1.5"/><circle cx="12.8" cy="7.3" r="4.3"/>',
  line: '<path d="M4 16 15.5 4.5M9.8 4.3h5.9v5.9"/>',
  pen: '<path d="m4 16 .8-3.4L13.3 4a1.7 1.7 0 0 1 2.5 2.5l-8.6 8.7z"/><path d="m11.8 5.5 2.6 2.6"/>',
  marker: '<path d="m6.5 11.5 6.7-7.7 3.3 2.9-6.7 7.7-3.9.7z"/><path d="M3.5 17.5h8"/>',
  eraser: '<path d="m8.3 16.5-4-4a1.5 1.5 0 0 1 0-2.1l6.3-6.3a1.5 1.5 0 0 1 2.1 0l3.5 3.5a1.5 1.5 0 0 1 0 2.1L9.5 16.5z"/><path d="m7.5 7.3 5.5 5.5M8 16.5h8.5"/>',
  frame: '<path d="M6 2.5v15M14 2.5v15M2.5 6h15M2.5 14h15"/>',
  comment: '<path d="M10 3.5c4 0 7 2.5 7 5.8s-3 5.8-7 5.8c-.8 0-1.5-.1-2.2-.3L4 16.5l.8-3C3.6 12.4 3 11 3 9.3c0-3.3 3-5.8 7-5.8z"/>',
  smile: '<circle cx="10" cy="10" r="7"/><path d="M7 11.8c.7 1.2 1.7 1.8 3 1.8s2.3-.6 3-1.8M7.6 7.8v.4M12.4 7.8v.4"/>',
  image: '<rect x="3" y="4" width="14" height="12" rx="2"/><circle cx="7.3" cy="8" r="1.3"/><path d="m3.5 14.5 4-3.7 2.6 2.3 3-3 3.5 3.3"/>',
  more: '<path d="M10 4v12M4 10h12"/>',
  card: '<rect x="3" y="4.5" width="14" height="11" rx="2"/><path d="M6 8h8M6 11.5h4.5"/>',
  table: '<rect x="3" y="4" width="14" height="12" rx="1.8"/><path d="M3 8h14M3 12h14M8 4v12"/>',
  mind: '<rect x="2.5" y="8" width="5" height="4" rx="1.5"/><path d="M7.5 10h2.3M9.8 10c2 0 .7-5 3.2-5M9.8 10c2 0 .7 5 3.2 5M9.8 10H13"/><path d="M13 5h4M13 10h4M13 15h4"/>',
  template: '<rect x="3" y="3.5" width="14" height="4.5" rx="1.3"/><rect x="3" y="11" width="6" height="5.5" rx="1.3"/><rect x="12" y="11" width="5" height="5.5" rx="1.3"/>',
  ai: '<path d="M9 3.5c.6 3.6 1.9 4.9 5.5 5.5-3.6.6-4.9 1.9-5.5 5.5C8.4 10.9 7.1 9.6 3.5 9 7.1 8.4 8.4 7.1 9 3.5zM15 12.5c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5z"/>',
  undo: '<path d="M7.5 4.5 4 8l3.5 3.5M4.5 8H12a4 4 0 0 1 0 8H8"/>',
  redo: '<path d="M12.5 4.5 16 8l-3.5 3.5M15.5 8H8a4 4 0 0 0 0 8h4"/>',
  home: '<path d="M12 4.5 6.5 10l5.5 5.5"/>',
  search: '<circle cx="9" cy="9" r="5.2"/><path d="m13 13 3.5 3.5"/>',
  dots: '<path d="M5 10h.01M10 10h.01M15 10h.01" stroke-width="2.6"/>',
  play: '<path d="M6.5 4.3v11.4l9-5.7z"/>',
  timer: '<circle cx="10" cy="11" r="6"/><path d="M10 7.8V11l2 1.5M8 2.8h4"/>',
  vote: '<path d="M6.5 9.5 9.3 3.5c1.3 0 2 .9 2 2v2.7h3.9c1 0 1.7.9 1.5 1.9l-1 5c-.2.8-.8 1.4-1.7 1.4H6.5zM6.5 9.5H4v7h2.5"/>',
  people: '<circle cx="7.5" cy="7" r="2.8"/><path d="M2.5 16c0-2.8 2.2-4.5 5-4.5s5 1.7 5 4.5M13 4.6a2.6 2.6 0 0 1 0 4.9M14.5 11.8c1.9.5 3 2 3 4.2"/>',
  close: '<path d="m5.5 5.5 9 9M14.5 5.5l-9 9"/>',
  check: '<path d="m4.5 10.5 3.7 3.7 7.3-8"/>',
  trash: '<path d="M4 5.5h12M8 5.5V4h4v1.5M5.5 5.5l.7 10.5h7.6l.7-10.5M8.5 8.5v4.5M11.5 8.5v4.5"/>',
  copy: '<rect x="7" y="7" width="9.5" height="9.5" rx="2"/><path d="M13 7V5.5a2 2 0 0 0-2-2H5.5a2 2 0 0 0-2 2V11a2 2 0 0 0 2 2H7"/>',
  lock: '<rect x="4.5" y="9" width="11" height="7.5" rx="2"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/>',
  unlock: '<rect x="4.5" y="9" width="11" height="7.5" rx="2"/><path d="M7 9V6.5a3 3 0 0 1 5.8-1"/>',
  link: '<path d="M8.5 11.5a3 3 0 0 0 4.3 0l2.5-2.5A3 3 0 0 0 11 4.7l-.8.8M11.5 8.5a3 3 0 0 0-4.3 0L4.7 11A3 3 0 0 0 9 15.3l.8-.8"/>',
  bold: '<path d="M6.5 4h4.3a2.9 2.9 0 0 1 0 5.8H6.5zM6.5 9.8h5a3.1 3.1 0 0 1 0 6.2h-5z"/>',
  italic: '<path d="M8.5 4h5M6.5 16h5M11.3 4 8.7 16"/>',
  underline: '<path d="M6 3.5v5.7a4 4 0 0 0 8 0V3.5M5 16.5h10"/>',
  strike: '<path d="M13.5 6.3C13 4.8 11.7 4 10 4 8 4 6.5 5 6.5 6.8c0 4 7.3 2 7.3 6.2 0 1.9-1.6 3-3.7 3-2 0-3.5-1-3.9-2.7M3.5 10h13"/>',
  left: '<path d="M4 5h12M4 9h7M4 13h12M4 17h7" transform="translate(0 -1)"/>',
  centerh: '<path d="M4 5h12M6.5 9h7M4 13h12M6.5 17h7" transform="translate(0 -1)"/>',
  right: '<path d="M4 5h12M9 9h7M4 13h12M9 17h7" transform="translate(0 -1)"/>',
  alignl: '<path d="M4 3.5v13M7 7h9M7 13h5" stroke-width="2"/>', alignc: '<path d="M10 3.5v13M5 7h10M7 13h6" stroke-width="2"/>', alignr: '<path d="M16 3.5v13M4 7h9M8 13h5" stroke-width="2"/>',
  alignt: '<path d="M3.5 4h13M7 7v9M13 7v5" stroke-width="2"/>', alignm: '<path d="M3.5 10h13M7 5v10M13 7v6" stroke-width="2"/>', alignb: '<path d="M3.5 16h13M7 4v9M13 8v5" stroke-width="2"/>',
  disth: '<path d="M4 4v12M16 4v12M10 6.5v7" stroke-width="2"/>', distv: '<path d="M4 4h12M4 16h12M6.5 10h7" stroke-width="2"/>',
  grid: '<rect x="3.5" y="3.5" width="5" height="5" rx="1.2"/><rect x="11.5" y="3.5" width="5" height="5" rx="1.2"/><rect x="3.5" y="11.5" width="5" height="5" rx="1.2"/><rect x="11.5" y="11.5" width="5" height="5" rx="1.2"/>',
  group: '<rect x="6" y="6" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/><path d="M3 5V3h2M15 3h2v2M17 15v2h-2M5 17H3v-2"/>',
  export: '<path d="M10 12.5V3.5M6.5 6.5 10 3l3.5 3.5M4 11v3.5a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V11"/>',
  import: '<path d="M10 3.5v9M6.5 9.5 10 13l3.5-3.5M4 11v3.5a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V11"/>',
  history: '<path d="M4 6.5A7 7 0 1 1 3 10M4 3v3.5h3.5M10 6.5V10l2.5 1.5"/>',
  folder: '<path d="M2.5 6a2 2 0 0 1 2-2h3l2 2h6a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z"/>',
  map: '<path d="M3 5.5 7.5 4l5 1.5L17 4v10.5L12.5 16l-5-1.5L3 16zM7.5 4v10.5M12.5 5.5V16"/>',
  help: '<circle cx="10" cy="10" r="7"/><path d="M8 8.2c0-1.2.9-2 2-2s2 .8 2 1.9c0 1.5-2 1.6-2 3M10 13.6v.1"/>',
  star: '<path d="m10 3.2 2.1 4.3 4.7.7-3.4 3.3.8 4.7-4.2-2.2-4.2 2.2.8-4.7-3.4-3.3 4.7-.7z"/>',
  down: '<path d="m6 8.5 4 4 4-4"/>', prev: '<path d="M12 4.5 6.5 10l5.5 5.5"/>', next: '<path d="M8 4.5 13.5 10 8 15.5"/>',
  fit: '<path d="M3.5 7V5a1.5 1.5 0 0 1 1.5-1.5h2M13 3.5h2A1.5 1.5 0 0 1 16.5 5v2M16.5 13v2a1.5 1.5 0 0 1-1.5 1.5h-2M7 16.5H5A1.5 1.5 0 0 1 3.5 15v-2"/>',
  minus: '<path d="M4.5 10h11"/>', tag: '<path d="M3.5 4.5v5.2l7 6.8 6-6-7-6.8H4.5a1 1 0 0 0-1 1zM7 7v.1"/>',
  laser: '<circle cx="10" cy="10" r="2.5"/><path d="M10 3v2.5M10 14.5V17M3 10h2.5M14.5 10H17M5 5l1.7 1.7M13.3 13.3 15 15M15 5l-1.7 1.7M6.7 13.3 5 15"/>',
  refs: '<path d="M10 5.6C8.5 4.4 6.3 4 3.5 4.2v10.4c2.8-.2 5 .2 6.5 1.4 1.5-1.2 3.7-1.6 6.5-1.4V4.2C13.7 4 11.5 4.4 10 5.6zM10 5.6V16"/>',
  chart: '<circle cx="7.6" cy="10" r="4.8"/><circle cx="12.4" cy="10" r="4.8"/>',
  route: '<circle cx="5" cy="15" r="1.8"/><path d="M6.8 15h5.4a2.6 2.6 0 0 0 0-5.2H8.4a2.6 2.6 0 0 1 0-5.2h6M12.4 2.6l2.2 2-2.2 2"/>',
  why: '<path d="M4 4.5h12M4 8h12"/><path d="M6.5 11.5h7l-3.5 4z" fill="currentColor"/>',
  swap: '<path d="M4 7h11M12 4l3 3-3 3M16 13H5M8 10l-3 3 3 3"/>', front: '<rect x="7" y="7" width="9.5" height="9.5" rx="1.8" fill="currentColor"/><path d="M4 12.5A1 1 0 0 1 3.5 12V5A1.5 1.5 0 0 1 5 3.5h7"/>',
};
export function icon(name) {
  const s = document.createElement("span");
  s.className = "ic";
  s.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${P[name] || ""}</svg>`;
  return s;
}
export const btn = (ic, label, onclick, props = {}) =>
  h("button.btn.icon", { title: label, "aria-label": label, onclick, ...props }, icon(ic));

// ---- 知らせ ----
export function toast(text, { action, run, ms = 5000, warn } = {}) {
  const el = h(warn ? "div.toast.warn" : "div.toast", { role: "status" }, h("span", {}, text));
  if (action) el.append(h("button.text", { onclick() { el.remove(); run(); } }, action));
  $("#toasts").append(el);
  setTimeout(() => el.remove(), ms);
  return el;
}

// ---- 浮かぶ面 ----
let open = null;
export function closePop(only) {
  if (!open || (only && open.key !== only)) return false;
  open.el.remove(); open.anchor?.setAttribute("aria-expanded", "false");
  const f = open.onclose; open = null; f?.();
  dispatchEvent(new Event("popclose"));
  return true;
}
export const popKey = () => open?.key;
export function refreshPop() {
  if (!open?.build || open.el.contains(document.activeElement) && document.activeElement.matches("input,textarea,select")) return;
  open.el.replaceChildren(...[open.build()].flat(9).filter(x => x != null && x !== false));
}
/** anchor のそばに出す。同じ物をもう一度押すと閉じる。 */
export function pop(key, anchor, build, { side = "bottom", cls = "", onclose } = {}) {
  if (open?.key === key) { closePop(); return null; }
  closePop();
  const el = h(`div.pop${cls && "." + cls}`, { role: "dialog" });
  el.append(...[build()].flat(9).filter(x => x != null && x !== false));
  document.body.append(el);
  place(el, anchor instanceof Element ? anchor.getBoundingClientRect() : anchor, side);
  open = { key, el, anchor: anchor instanceof Element ? anchor : null, build, onclose, side };
  open.anchor?.setAttribute("aria-expanded", "true");
  el.querySelector("[data-focus]")?.focus();
  return el;
}
/** 開いている面を、動いた相手のそばへ置き直す。 */
export const movePop = (key, a) => { if (open?.key === key) place(open.el, a, open.side); };
/** 面を置いてよい、いちばん下。狭い画面では、下に並んだ道具の上まで。 */
export const floor = () => { const r = $("#tools")?.getBoundingClientRect(); return r?.height && r.width > r.height ? r.top : innerHeight; };
function place(el, a, side) {
  const w = el.offsetWidth, t = el.offsetHeight, g = 10, low = floor();
  let x = side === "right" ? a.right + g : side === "end" ? a.right - w : a.left + (a.width || 0) / 2 - w / 2;
  let y = side === "right" ? a.top + (a.height || 0) / 2 - t / 2 : a.bottom + g;
  if (side !== "right" && y + t > low - 6 && a.top - g - t > 8) y = a.top - g - t;
  el.style.left = `${clamp(x, 8, Math.max(8, innerWidth - w - 8))}px`;
  el.style.top = `${clamp(y, 8, Math.max(8, low - t - 6))}px`;
}
addEventListener("pointerdown", e => {
  if (open && !open.el.contains(e.target) && !open.anchor?.contains(e.target)) closePop();
}, true);

addEventListener("keydown", e => { if (e.key === "Escape" && open && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); e.stopPropagation(); closePop(); } }, true);

/** 縦に並ぶ選択肢。項目は [絵, 言葉, 動き, キー, 危険] か、"-"（区切り）。 */
export const menu = items => h("div.menu", { role: "menu" }, items.filter(Boolean).map(m => m === "-" ? h("hr") :
  h("button" + (m[4] ? ".danger" : ""), { role: "menuitem", onclick(e) { closePop(); m[2](e); } }, m[0] ? icon(m[0]) : h("span.ic"), h("span", {}, m[1]), m[3] && h("kbd", {}, m[3]))));

/** 中央に出る面。閉じるまで待ち、閉じ方を返す。 */
export function dialog(title, body, buttons = [["閉じる", null, "main"]], cls = "") {
  return new Promise(done => {
    const d = h(`dialog${cls && "." + cls}`, { "aria-label": title });
    let result = null;
    const form = h("form", { onsubmit(e) { e.preventDefault(); const m = buttons.at(-1); result = typeof m[1] === "function" ? m[1]() : m[1]; if (result !== false) d.close(); } },
      h("h2", {}, title), body,
      buttons.length ? h("div.end", {}, buttons.map(([label, value, kind], i) => h(`button.btn${kind ? "." + kind : ""}`, {
        type: i === buttons.length - 1 ? "submit" : "button",
        onclick: i === buttons.length - 1 ? null : () => { result = typeof value === "function" ? value() : value; if (result !== false) d.close(); },
      }, label))) : null);
    d.append(form);
    d.addEventListener("pointerdown", e => { if (e.target === d) d.close(); });
    d.addEventListener("close", () => { d.remove(); done(result); });
    document.body.append(d);
    d.showModal();
  });
}

// ---- 通信 ----
export async function api(path, body, opt = {}) {
  let r;
  try {
    r = await fetch(path, body === undefined ? opt : { method: "POST", body: body instanceof Blob || body instanceof ArrayBuffer ? body : JSON.stringify(body), ...opt });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new Error("アプリにつながりません。「ホワイトボード」を開き直してください。");
  }
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || (r.status === 413 ? "ファイルが大きすぎます。" : "うまくいきませんでした。もう一度試してください。"));
  return r.json();
}
/** ファイルの渡し方を替える所。claude.ai では、ページから直にダウンロードできない。 */
export const out = { save: null };
export function download(blob, name) {
  name = name.replace(/[\\/:*?"<>|]/g, "_");
  if (out.save) return out.save(blob, name);
  const a = h("a", { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export const ago = ms => {
  const d = new Date(ms), t = new Date(), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const n = Math.round((day(t) - day(d)) / 864e5), hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  return n === 0 ? `今日 ${hm}` : n === 1 ? `昨日 ${hm}` : d.getFullYear() === t.getFullYear() ? `${d.getMonth() + 1}月${d.getDate()}日 ${hm}` : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
};
