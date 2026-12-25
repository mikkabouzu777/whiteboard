// 部品に付ける「経緯」。ふだんは右下に下矢印だけを出しておき、押すと開く。開いているのは、その人の画面だけ。
import { btn, closePop, cut, h, popKey } from "./util.js";
import { beside } from "./beside.js";
import { store, ui } from "./view.js";

const HEAD = /^([^\s：]{1,5})：\s*(.+)$/;  // 「理由：…」のように始まる行は、頭を見出しにする
let draft = null, render = null;
const save = (id, text) => { const v = cut(text.trim(), 5000) || null, it = store.get(id); if (it && (it.why || null) !== v) store.change([[id, { why: v }]]); };

export function openWhy(id, write = false) {
  const it = store.get(id);
  if (!it || write && store.readonly) return;
  closePop();
  draft = write ? it.why || "" : null;
  const build = () => {
    const text = store.get(id)?.why || "";
    if (draft === null) {
      const l = text.split("\n").map(s => s.trim()).filter(Boolean);
      return [h("div.top", {}, h("h3", {}, "経緯"), !store.readonly && btn("pen", "経緯を書き直す", () => { draft = text; show(); })), l.some(s => HEAD.test(s)) ? h("dl.parts", {}, l.map(s => { const [, k, v] = HEAD.exec(s) || [, "", s]; return [h("dt", {}, k), h("dd", {}, v)]; })) : l.length > 1 ? h("ol.steps", {}, l.map(s => h("li", {}, s))) : h("p.said", {}, l[0] || "")];
    }
    const t = h("textarea", { "data-focus": 1, rows: 7, maxlength: 5000, placeholder: "なぜそうなったか。1行に1つずつ書きます。\n「理由：」「心配：」などで始めると、見出しになります", "aria-label": "経緯", oninput() { draft = t.value; }, onkeydown(e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) done(); } });
    t.value = draft;
    const done = () => { save(id, draft); draft = null; store.get(id)?.why ? show() : closePop(); };
    return [h("h3", {}, "経緯"), h("div.field", {}, t), h("div.end", {}, h("button.btn.small", { onclick() { draft = null; store.get(id)?.why ? show() : closePop(); } }, "やめる"), h("button.btn.small.main", { onclick: done }, "残す"))];
  };
  const show = render = beside("why", id, build, { cls: "why", busy: () => draft !== null, onclose() { if (draft !== null) save(id, draft); draft = null; render = null; } });  // 書いている途中で外を押しても、書いた分は残す
}
/** ほかの人が書き直した、部品が消えた。書いている途中なら、そのまま続ける。 */
export function syncWhy() {
  if (popKey() !== "why") return;
  const it = store.get(ui.why);
  if (!it || draft === null && !it.why) return closePop("why");
  if (draft === null) render?.();
}
