// 文字を書く。canvas の上に、同じ大きさ・同じ折り返しの入力欄を重ねる。
import { $, cut } from "./util.js";
import { loosen } from "./store.js";
import { cssFont, LH } from "./text.js";
import { EDITABLE, sized, textBox } from "./boxes.js";
import { box, cam, dirty, goto, onPaint, store, toScreen, ui } from "./view.js";

const wrap = $("#edbox"), ed = $("#ed");
let armed = null, touch = false;
export const hooks = { next() {}, key() {}, changed() {} };
export const editing = () => ui.edit;

const field = it => it.type === "frame" ? "title" : ui.cell ? `cells/${ui.cell}` : "text";
const value = it => (it.type === "frame" ? it.title : ui.cell ? it.cells?.[ui.cell] : it.text) || "";

function spot(it) {
  if (it.type === "frame") return { x: 0, y: -26 / cam.z, w: Math.max(it.w, 200 / cam.z), h: 24 / cam.z, fs: 13 / cam.z, st: { al: "l", va: "m" }, color: "#1D1D1F" };
  return textBox(it, ui.cell, store.get);
}
function place() {
  const id = ui.edit || armed, it = id && store.get(id);
  if (!it) { if (ui.edit) end(); armed = null; wrap.hidden = true; return; }
  const b = spot(it);
  if (!b) { end(); return; }
  const line = it.type === "line", z = cam.z, st = b.st;
  const m = line ? toScreen(0, 0) : toScreen(it.x + it.w / 2, it.y + it.h / 2);
  wrap.hidden = false;
  wrap.style.transform = `translate(${m.x}px,${m.y}px) rotate(${it.r || 0}deg) scale(${z}) translate(${(line ? 0 : -it.w / 2) + b.x}px,${(line ? 0 : -it.h / 2) + b.y}px)`;
  wrap.style.width = `${b.w}px`; wrap.style.height = `${b.h}px`;
  wrap.style.alignItems = st.va === "t" ? "flex-start" : st.va === "b" ? "flex-end" : "center";
  wrap.style.justifyContent = b.free ? "center" : "stretch";
  ed.style.font = cssFont(st, b.fs); ed.style.lineHeight = LH;
  ed.style.textAlign = st.al === "l" ? "left" : st.al === "r" ? "right" : "center";
  ed.style.color = b.color; ed.style.caretColor = b.color;
  ed.style.textDecoration = [st.u && "underline", st.s && "line-through"].filter(Boolean).join(" ") || "none";
  ed.style.width = b.free ? "auto" : "100%"; ed.style.whiteSpace = b.free ? "pre" : "pre-wrap";
  ed.style.minWidth = `${b.fs}px`;
  wrap.classList.toggle("armed", !ui.edit);
  wrap.classList.toggle("line", line);
}
onPaint(place);

/** 書き始める。all なら今の文字を全部選んだ状態にする。 */
export function begin(id, { cell = null, all = false } = {}) {
  if (ui.edit) end();
  const it = store.get(id);
  if (!it || store.readonly) return;
  if (it.locked) return hooks.changed("locked");
  const other = [...ui.peers.values()].find(p => p.edit === id && (!cell || p.cell === cell));
  if (other) return hooks.changed("busy", other.name);
  armed = null;
  ui.edit = id; ui.cell = cell;
  const b = spot(it);
  if (!b) { ui.edit = ui.cell = null; return; }
  if (b.fs * cam.z < 9 && it.type !== "frame") goto(box(it), { max: Math.max(1, 14 / b.fs), pad: 160 });
  store.begin();
  ed.value = value(it);
  place(); dirty();
  ed.focus({ preventScroll: true });
  all ? ed.select() : ed.setSelectionRange(ed.value.length, ed.value.length);
  hooks.changed("begin");
}
export function end() {
  const id = ui.edit;
  if (!id) return;
  const it = store.get(id);
  ui.edit = ui.cell = null;
  if (it?.type === "text" && !it.text?.trim()) { store.change([...loosen(new Set([id]), store.items), [id, null]]); ui.sel.delete(id); }
  store.commit();
  ed.blur(); wrap.hidden = true;
  dirty(); hooks.changed("end");
}
/** 1つだけ選んでいるときは、見えない入力欄を置いておく。すぐ打ち始められ、日本語入力の1文字目も落ちない。 */
export function arm() {
  if (ui.edit) return;
  const it = ui.sel.size === 1 && store.get([...ui.sel][0]);
  const ok = it && !touch && EDITABLE.has(it.type) && it.type !== "card" && !it.locked && !store.readonly && !ui.vote?.on && !document.querySelector("dialog[open]");
  if (!ok) { if (armed) { armed = null; ed.blur(); wrap.hidden = true; } return; }
  armed = it.id;
  ed.value = value(it);
  place();
  ed.focus({ preventScroll: true });
  ed.setSelectionRange(ed.value.length, ed.value.length);
}
addEventListener("popclose", () => { if ((armed || ui.edit) && document.activeElement === document.body) ed.focus({ preventScroll: true }); });
/** 選んでいるだけの間に、ほかの人が書き直したら、入力欄も新しい中身にする。 */
export function fresh() {
  if (!armed || ui.edit) return;
  const it = store.get(armed);
  if (!it || it.locked) return arm();
  if (ed.value !== value(it)) { ed.value = value(it); ed.setSelectionRange(ed.value.length, ed.value.length); }
}
export const isArmed = () => !!armed && document.activeElement === ed;
export const setTouch = t => { touch = t; };

function promote() {
  if (!armed) return;
  const id = armed; armed = null;
  const other = [...ui.peers.values()].find(p => p.edit === id);
  if (other) { ed.blur(); return hooks.changed("busy", other.name); }
  ui.edit = id; store.begin(); place(); dirty(); hooks.changed("begin");
}
ed.addEventListener("compositionstart", promote);
ed.addEventListener("beforeinput", e => {
  if (e.inputType.startsWith("history") && armed) return e.preventDefault();
  promote();
});
ed.addEventListener("input", () => {
  const it = store.get(ui.edit);
  if (!it) return;
  const k = field(it), v = cut(ed.value, 20000);
  const next = ui.cell ? { ...it, cells: { ...it.cells, [ui.cell]: v } } : { ...it, [k]: v };
  store.change([[it.id, { [k]: v || null, ...sized(next) }]]);
});
ed.addEventListener("keydown", e => {
  if (!ui.edit) return;  // まだ書いていないときは、画面全体の操作として扱う
  e.stopPropagation();
  if (e.isComposing || e.keyCode === 229) return;
  const it = store.get(ui.edit), mod = e.ctrlKey || e.metaKey, cell = ui.cell;
  const stop = () => e.preventDefault();
  if (e.key === "Escape") { stop(); end(); }
  else if (e.key === "Enter" && mod) { stop(); end(); }
  else if (e.key === "Enter" && !e.shiftKey && ["mind", "frame", "line", "table"].includes(it?.type)) { stop(); end(); hooks.next(it.id, "enter", cell); }
  else if (e.key === "Tab" && it) { stop(); end(); hooks.next(it.id, e.shiftKey ? "back" : "tab", cell); }
  else if (mod && ["b", "i", "u"].includes(e.key.toLowerCase())) { stop(); hooks.key(e.key.toLowerCase()); }
});
ed.addEventListener("blur", () => setTimeout(() => { if (ui.edit && document.activeElement !== ed && document.hasFocus() && !document.activeElement?.closest?.(".bar")) end(); }, 0));
