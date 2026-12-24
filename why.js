// 部品に付ける「経緯」。ふだんは右下に下矢印だけを出しておき、押すと開く。開いているのは、その人の画面だけ。
import { btn, closePop, cut, floor, h, movePop, pop, popKey } from "./util.js";
import { whyBox } from "./draw.js";
import { box, cam, dirty, onPaint, store, toScreen, ui } from "./view.js";
import { around, spin } from "./route.js";

const HEAD = /^([^\s：]{1,5})：\s*(.+)$/;  // 「理由：…」のように始まる行は、頭を見出しにする
let draft = null, face = null, shut = { id: null, at: 0 }, render = null;
const spot = it => {  // 矢印の、画面での場所
  const b = whyBox(it, cam.z), p = spin(it.x + b.x + b.w / 2, it.y + b.y + b.h / 2, it.x + it.w / 2, it.y + it.h / 2, it.r), c = toScreen(p.x, p.y), w = b.w * cam.z, t = b.h * cam.z;
  return { left: c.x - w / 2, right: c.x + w / 2, top: c.y - t / 2, bottom: c.y + t / 2, width: w, height: t };
};
/** 矢印に重ならないように、上下の広い方に収まる高さで置く。 */
function settle(it) {
  const a = spot(it), room = Math.max(a.top, floor() - a.bottom) - 20;
  face.style.maxHeight = `${Math.max(140, Math.min(440, room))}px`;
  movePop("why", a);
}
/** いま押した指やマウスで閉じた物。同じ矢印を押したときに、開き直さないため。 */
export const justShut = e => shut.at >= e.timeStamp ? shut.id : null;
const save = (id, text) => { const v = cut(text.trim(), 5000) || null, it = store.get(id); if (it && (it.why || null) !== v) store.change([[id, { why: v }]]); };

export function openWhy(id, write = false) {
  const it = store.get(id);
  if (!it || write && store.readonly) return;
  closePop();
  draft = write ? it.why || "" : null; ui.why = id; dirty();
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
  face = pop("why", spot(it), build, { cls: "why", onclose() { if (draft !== null) save(id, draft); draft = null; render = null; ui.why = null; shut = { id, at: performance.now() }; dirty(); } });  // 書いている途中で外を押しても、書いた分は残す
  const show = render = () => { face.replaceChildren(...build().filter(Boolean)); face.querySelector("[data-focus]")?.focus(); settle(store.get(id)); };
  settle(it);
}
/** ほかの人が書き直した、部品が消えた。書いている途中なら、そのまま続ける。 */
export function syncWhy() {
  if (popKey() !== "why") return;
  const it = store.get(ui.why);
  if (!it || draft === null && !it.why) return closePop("why");
  if (draft === null) render?.();
}
onPaint(() => {  // 見る場所が動いたら、付いていく
  if (popKey() !== "why") return;
  const it = store.get(ui.why); if (!it) return;
  const b = around(it), a = toScreen(b.x, b.y), z = toScreen(b.x + b.w, b.y + b.h);
  if (z.x < 0 || z.y < 0 || a.x > innerWidth || a.y > innerHeight) return draft === null && closePop("why");
  settle(it);
});
