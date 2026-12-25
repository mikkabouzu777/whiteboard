// 左の道具と、選んだ部品の上に出る帯、右クリックの一覧。
import { $, btn, clamp, closePop, dialog, h, icon, menu, pop, refreshPop, toast, uid } from "./util.js";
import * as A from "./actions.js";
import * as edit from "./edit.js";
import { setTool, on, jump, openLink } from "./input.js";
import { INK, KINDS, shapePath, STICKY, TINT } from "./shapes.js";
import { FONT_NAMES } from "./text.js";
import { EDITABLE, sized, STATUS, textBox } from "./boxes.js";
import { box, cross, fitAll, goto, onPaint, selBox, selected, store, toScreen, ui } from "./view.js";
import { around, lineGeo, union } from "./route.js";
import { clean } from "./store.js";
import { layoutMind } from "./mind.js";
import { preview, TEMPLATES } from "./templates.js";
import { refsOf } from "./draw.js";

const svg = (kind, w = 26, hh = 20, attr = {}) => {
  const s = h("canvas"), k = 2, x = s.getContext("2d"); s.width = (w + 4) * k; s.height = (hh + 4) * k; s.style.width = `${w + 4}px`; s.style.height = `${hh + 4}px`;
  x.scale(k, k); x.translate(2, 2); const p = shapePath(kind, w, hh); x.lineWidth = 1.5; x.lineJoin = "round"; x.strokeStyle = attr.color || "#1D1D1F"; if (!p.open) x.stroke(p.path); if (p.lines) x.stroke(p.lines); return s;
};
export function swatches(colors, cur, set, { none, custom = true } = {}) {
  const el = h("div.swatches", {}, none && h("button.sw.none", { title: none, "aria-label": none, "aria-pressed": String(!cur || cur === "none"), onclick: () => set("none") }),
    colors.map(c => h("button.sw", { vars: { "--c": c }, title: c, "aria-label": `色 ${c}`, "aria-pressed": String(cur === c), onclick: () => set(c) })));
  if (custom) el.append(h("label.sw.any", { title: "ほかの色" }, h("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(cur) ? cur : "#007AFF", oninput(e) { set(e.target.value.toUpperCase()); } })));
  return el;
}
const row = (name, ...kids) => h("div.row", {}, h("span", {}, name), h("div.seg", {}, kids));
const opt = (label, on, run, kid) => h("button", { title: label, "aria-label": label, "aria-pressed": String(!!on), onclick: run }, kid || label);
const lineIcon = d => { const s = icon(""); s.innerHTML = `<svg viewBox="0 0 20 20">${d}</svg>`; return s; };
const ROUTES = [["elbow", "直角に曲がる線", '<path d="M3 15h7V5h7"/>'], ["curve", "曲線", '<path d="M3 15C11 15 9 5 17 5"/>'], ["straight", "まっすぐな線", '<path d="M3 16 17 4"/>']];
const CAPS = [["none", "なし", '<path d="M3 10h14"/>'], ["arrow", "矢印", '<path d="M3 10h14M12.5 5.5 17 10l-4.5 4.5"/>'], ["tri", "塗った矢印", '<path d="M3 10h9"/><path d="M11 6v8l6-4z" fill="currentColor"/>'], ["dot", "丸", '<path d="M3 10h9"/><circle cx="14.5" cy="10" r="2.5" fill="currentColor"/>'], ["bar", "1つ", '<path d="M3 10h13M16 6v8"/>'], ["many", "複数", '<path d="M3 10h14M17 5.5 11.5 10l5.5 4.5"/>']];
const DASHES = [[0, "実線", '<path d="M3 10h14"/>'], [1, "破線", '<path d="M3 10h3.5M8.3 10h3.5M13.5 10H17"/>'], [2, "点線", '<path d="M4 10h.01M8 10h.01M12 10h.01M16 10h.01" stroke-width="2.2"/>']];
const EMOJI = "👍 👏 ❤️ 🎉 😂 😮 🤔 🙏 🔥 ⭐ ✅ ❌ ❓ ❗ 💡 📌 🚩 👀 💪 🙌 😊 😢 😡 🥳 ⏰ 📷 🎬 🎵 🚀 💬 1️⃣ 2️⃣ 3️⃣ ➡️ ⬆️ ⬇️".split(" ");

// ---- 左の道具 ----
const TOOLS = [["select", "選ぶ", "V"], ["hand", "動かして見る", "H"], "-", ["sticky", "付箋", "N", fSticky], ["text", "文字", "T"], ["shape", "図形", "S", fShape], ["line", "線", "L", fLine], ["pen", "ペン", "P", fPen], ["frame", "枠", "F", fFrame], ["comment", "コメント", "C"], ["more", "ほかの部品", "", fMore], "-", ["template", "ひな形", ""], ["ai", "AIに頼む", ""]];
/** スマホなど、狭い画面。道具は下に1列で並べ、よく使う物だけを出す。残りは「ほかの部品」の中。 */
const small = matchMedia("(max-width: 700px), (max-height: 500px)"), MAIN = ["select", "sticky", "text", "shape", "line", "pen", "more"], REST = [["hand", "動かして見る"], ["frame", "枠"], ["comment", "コメント"], ["template", "ひな形"], ["ai", "AIに頼む"]];
small.addEventListener("change", () => { closePop(); if ($("#tools").childElementCount) { buildTools(); markTool(ui.tool); } });
const side = () => ({ side: small.matches ? "bottom" : "right" });
function fSticky() {
  const set = c => { A.remember("sticky", { color: c }); refreshPop(); };
  return [h("h3", {}, "付箋の色"), swatches(STICKY, A.recall("sticky", { color: "#FFE680" }).color, set), h("button.btn.wide", { onclick() { closePop(); bulk(); } }, "まとめて入れる")];
}
async function bulk() {
  const t = h("textarea", { rows: 8, placeholder: "1行が1枚になります", "aria-label": "付箋にする文字" });
  if (await dialog("付箋をまとめて入れる", t, [["やめる", null], ["入れる", true, "main"]])) { const l = t.value.split("\n").filter(x => x.trim()); if (l.length) { setTool("select"); goto(A.notes(l, A.middle()) && selBox(), { max: 1 }); } }
}
function fShape() {
  const cur = A.recall("shape", { kind: "round" }).kind;
  return [h("h3", {}, "図形"), h("div.kinds", {}, KINDS.map(([k, n]) => h("button", { title: n, "aria-label": n, "aria-pressed": String(cur === k), onclick() { A.remember("shape", { kind: k }); setTool("shape"); refreshPop(); } }, svg(k))))];
}
function fLine() {
  const cur = A.recall("line", { route: "elbow", sb: "arrow" });
  const set = p => { A.remember("line", p); refreshPop(); };
  return [row("形", ROUTES.map(([r, n, d]) => opt(n, cur.route === r, () => set({ route: r }), lineIcon(d)))), row("矢印", opt("なし", cur.sb === "none", () => set({ sb: "none", sa: "none" }), lineIcon(CAPS[0][2])), opt("片方", cur.sb !== "none" && (cur.sa || "none") === "none", () => set({ sb: "arrow", sa: "none" }), lineIcon(CAPS[1][2])), opt("両方", (cur.sa || "none") !== "none", () => set({ sb: "arrow", sa: "arrow" }), lineIcon('<path d="M3 10h14M12.5 5.5 17 10l-4.5 4.5M7.5 5.5 3 10l4.5 4.5"/>')))];
}
function fPen() {
  const t = ui.tool === "marker" ? "marker" : "pen", d = t === "marker" ? { color: "#FFCC00", sw: 18 } : { color: "#1D1D1F", sw: 3 }, cur = A.recall(t, d), set = p => { A.remember(t, p); if (ui.tool === "eraser") setTool("pen"); refreshPop(); };
  const go = x => () => { setTool(x); refreshPop(); };
  return [h("div.seg.big", {}, opt("ペン", ui.tool === "pen", go("pen"), icon("pen")), opt("蛍光ペン", ui.tool === "marker", go("marker"), icon("marker")), opt("消しゴム", ui.tool === "eraser", go("eraser"), icon("eraser"))),
    ui.tool !== "eraser" && [swatches(INK, cur.color, c => set({ color: c })), row("太さ", (t === "marker" ? [10, 18, 30] : [1.5, 3, 6, 12]).map(w => opt(`太さ ${w}`, cur.sw === w, () => set({ sw: w }), h("i.dot", { style: { width: `${clamp(w, 3, 18)}px`, height: `${clamp(w, 3, 18)}px` } }))))]];
}
const RATIO = [["16:9", 800, 450], ["4:3", 800, 600], ["正方形", 600, 600], ["A4 横", 842, 595], ["A4 縦", 595, 842], ["スマホ", 390, 844]];
function fFrame() { return [h("h3", {}, "枠の大きさ"), h("div.menu", {}, RATIO.map(([n, w, x]) => h("button", { onclick() { setTool("frame", { w, h: x }); } }, h("span.ic", {}, h("i.ratio", { style: { width: `${16 * Math.min(1, w / x)}px`, height: `${16 * Math.min(1, x / w)}px` } })), h("span", {}, n), h("kbd", {}, `${w}×${x}`)))), h("p.hint", {}, "ボードの上を引っぱると、好きな大きさにできます。")]; }
function fMore() {
  const go = (t, o) => () => { closePop(); setTool(t, o); };
  const rest = small.matches ? REST.filter(r => r[0] !== "ai" || on.role() === "owner").map(([t, n]) => [t, n, () => { closePop(); t === "template" ? templates() : t === "ai" ? on.side("ai") : setTool(t); }]) : [];
  return [h(small.matches ? "div.more" : "div.menu", {}, [...rest, ["card", "カード", go("card"), "D"], ["table", "表", tablePick], ["mind", "マインドマップ", go("mind")], ["image", "画像", () => { closePop(); $("#pick").click(); }], ["laser", "指し棒", go("laser"), "K"]].map(([ic, n, f, k]) => h("button", { onclick: f }, icon(ic), h("span", {}, n), k && h("kbd", {}, k)))), h("h3", {}, "スタンプ"), emojis(ch => go("emoji", { ch })())];
}
export const emojis = run => h("div.emojis", {}, EMOJI.map(ch => h("button", { "aria-label": ch, onclick: () => run(ch) }, ch)));
function tablePick() {
  closePop();
  const el = h("div.tpick"), lab = h("p.hint", {}, "大きさを選ぶ"), paint = (x, y) => [...el.children].forEach((b, i) => b.classList.toggle("on", i % 8 <= x && Math.floor(i / 8) <= y));
  for (let i = 0; i < 48; i++) { const x = i % 8, y = Math.floor(i / 8); el.append(h("button", { "aria-label": `${y + 1}行 ${x + 1}列`, onpointerenter() { paint(x, y); lab.textContent = `${y + 1}行 × ${x + 1}列`; }, onclick() { closePop(); setTool("select"); A.addTable(Array.from({ length: y + 1 }, () => Array(x + 1).fill("")), A.middle()); } })); }
  pop("tpick", $("#tools [data-t=more]"), () => [h("h3", {}, "表"), el, lab], side());
}
export function buildTools() {
  if (store.readonly) return $("#tools").replaceChildren(...TOOLS.slice(0, 2).map(toolBtn), toolBtn(["laser", "指し棒", "K"]));
  $("#tools").replaceChildren(...TOOLS.filter(t => small.matches ? MAIN.includes(t[0]) : t[0] !== "ai" || on.role() === "owner").map(t => t === "-" ? h("hr") : toolBtn(t)));  // AIは、持ち主だけが使える
  $("#undo").replaceChildren(btn("undo", "元に戻す（Ctrl+Z）", () => jump(store.undo()), { id: "b-undo" }), btn("redo", "やり直す（Ctrl+Y）", () => jump(store.redo()), { id: "b-redo" }));
  history();
}
const toolBtn = ([t, n, k, fly]) => {
  const b = btn(t, k ? `${n}（${k}）` : n, () => {
    if (t === "template") return templates();
    if (t === "ai") return on.side("ai");
    if (t !== "more") setTool(t);
    if (fly) pop(`tool-${t}`, b, fly, side()); else closePop();
  }, { "data-t": t });
  return b;
};
export function history() { const u = $("#b-undo"); if (u) { u.disabled = !store.undos.length; $("#b-redo").disabled = !store.redos.length; } }
export function markTool(t) {
  for (const b of document.querySelectorAll("#tools [data-t]")) b.setAttribute("aria-pressed", String(b.dataset.t === t || b.dataset.t === "pen" && (t === "marker" || t === "eraser") || b.dataset.t === "more" && ["card", "mind", "emoji", ...small.matches ? REST.map(r => r[0]) : []].includes(t)));
}
/** ひな形などの並びを、空いている所に置いて見せる。 */
export function drop(items, { show = true, select = true } = {}) {
  const { b, x, y } = room(items), z = store.top();
  store.change(items.map(i => {
    const it = clean(i);
    if (it.x != null) { it.x += x - b.x; it.y += y - b.y; }
    for (const e of ["a", "b"]) if (it.type === "line" && !it[e].id) it[e] = { x: it[e].x + x - b.x, y: it[e].y + y - b.y };
    return [i.id, { $new: 1, ...it, z: z + (it.z || 0), by: A.me.name }];
  }));
  if (select) A.select(items.map(i => i.id));
  if (show) goto({ x, y, w: b.w, h: b.h }, { max: 1 });
}
function room(items) {
  const laid = new Map(items.map(i => [i.id, { ...i }])); layoutMind(laid); items = [...laid.values()].filter(i => !i.hid);
  const get = id => items.find(i => i.id === id), b = union(items.map(i => i.type === "line" ? lineGeo(i, get).box : around(i))), m = A.middle();
  const all = store.sorted.filter(i => i.type !== "comment").map(box), here = { x: m.x - b.w / 2, y: m.y - b.h / 2, w: b.w, h: b.h };
  const wide = { x: here.x - 40, y: here.y - 40, w: b.w + 80, h: b.h + 80 };
  if (!all.some(r => cross(r, wide))) return { b, x: here.x, y: here.y };
  const u = union(all);
  return { b, x: u.x + u.w + 120, y: u.y };
}
export async function templates() {
  closePop();
  const id = await dialog("ひな形", h("div.temps", {}, TEMPLATES.map(([k, n, d, f]) => h("button", { type: "button", onclick(e) { const dl = e.currentTarget.closest("dialog"); dl.returnValue = k; dl.close(k); drop(f(), { select: false }); setTool("select"); } }, preview(f(), 232, 140), h("b", {}, n), h("small", {}, d)))), [["閉じる", null]], "wide");
  return id;
}

// ---- 選んだ部品の帯 ----
const bar = $("#bar");
bar.addEventListener("pointerdown", e => { if (!e.target.closest("input")) e.preventDefault(); });
let sig = "";
const b = (ic, n, f, p = {}) => { const x = btn(ic, n, f, p.on == null ? {} : { "aria-pressed": String(!!p.on) }); return x; };
const chip = (color, n, build, ring) => { const x = h(`button.btn.icon.chip${ring ? ".ring" : ""}`, { title: n, "aria-label": n, vars: { "--c": color && color !== "none" ? color : "transparent" }, onclick: () => pop(n, x, build) }, h("i")); return x; };
const drops = (ic, n, build) => { const x = h("button.btn.icon.drop", { title: n, "aria-label": n, onclick: () => pop(n, x, build) }, ic instanceof Element ? ic : icon(ic)); return x; };
const upd = (p, type, ok) => { A.patch(p, ok); if (type) A.remember(type, p); refreshPop(); };

function sizePop(one) {
  const cur = () => { const i = selected()[0]; return i && Math.round((i.fs || textBox(i, null, store.get)?.fs || 14) * 10) / 10; };
  const set = v => upd({ fs: v }, one === "text" ? "text" : null, i => A.STYLED.has(i.type) && i.type !== "mind" && i.type !== "card");
  const auto = ["sticky", "shape"].includes(one);
  return () => [h("div.row", {}, h("span", {}, "大きさ"), h("input.num", { type: "number", min: 4, max: 400, value: cur(), "aria-label": "文字の大きさ", onchange(e) { const v = clamp(+e.target.value || 14, 4, 400); set(v); } })),
    h("div.menu.short", {}, auto && h("button", { "aria-pressed": String(!selected()[0]?.fs), onclick: () => set(null) }, h("span", {}, "箱に合わせる")), [12, 14, 18, 24, 36, 48, 72, 120].map(v => h("button", { "aria-pressed": String(selected()[0]?.fs === v), onclick: () => set(v) }, h("span", {}, v))))];
}
const styled = i => A.STYLED.has(i.type);
function letters(list) {
  const f = list[0], out = [];
  if (list.some(i => !["mind", "card"].includes(i.type))) { const x = h("button.btn.size", { title: "文字の大きさ", "aria-label": "文字の大きさ", onclick: () => pop("size", x, sizePop(f.type)) }, f.fs ? String(Math.round(f.fs)) : ["sticky", "shape"].includes(f.type) ? "自動" : String(f.type === "text" ? 20 : 14)); out.push(x); }
  out.push(drops("bold", "文字の見た目", () => [
    h("div.seg", {}, [["b", "bold", "太字"], ["i", "italic", "斜め"], ["u", "underline", "下線"], ["s", "strike", "打ち消し線"]].map(([k, ic, n]) => opt(n, selected().every(i => i[k]), () => { A.toggleStyle(k); refreshPop(); }, icon(ic)))),
    list.some(i => i.type !== "mind" && i.type !== "line" && i.type !== "card") && h("div.seg", {}, [["l", "left", "左"], ["c", "centerh", "中央"], ["r", "right", "右"]].map(([v, ic, n]) => opt(n, (selected()[0]?.al || (f.type === "text" || f.type === "table" ? "l" : "c")) === v, () => upd({ al: v }), icon(ic)))),
    list.some(i => ["sticky", "shape"].includes(i.type)) && h("div.seg", {}, [["t", "alignt", "上"], ["m", "alignm", "中"], ["b", "alignb", "下"]].map(([v, ic, n]) => opt(n, (selected()[0]?.va || "m") === v, () => upd({ va: v }), icon(ic)))),
    h("div.seg", {}, Object.entries(FONT_NAMES).map(([k, n]) => opt(n, (selected()[0]?.font || "g") === k, () => upd({ font: k === "g" ? null : k })))),
    f.type !== "card" && f.type !== "table" && [h("h3", {}, "文字の色"), swatches(INK, selected()[0]?.tc, c => upd({ tc: c }))],
  ]));
  return out;
}
function tableBar(it) {
  const at = () => { const [r, c] = (ui.cell || "").split(":"), t = store.get(it.id), y = t.rows.findIndex(v => v.i === r), x = t.cols.findIndex(v => v.i === c); return { t, y: y < 0 ? t.rows.length - 1 : y, x: x < 0 ? t.cols.length - 1 : x }; };
  const put = p => { const t = store.get(it.id), n = { ...t, ...p }; for (const k in p) if (k.startsWith("cells/")) delete n[k]; store.change([[it.id, { ...p, ...sized(n) }]]); };
  const cut = (t, keep) => Object.fromEntries(Object.keys(t.cells || {}).filter(k => !keep(k)).map(k => [`cells/${k}`, null]));
  const x = drops("table", "行と列", () => menu([
    ["more", "下に行を足す", () => { const { t, y } = at(); put({ rows: [...t.rows.slice(0, y + 1), { i: uid().slice(0, 5), h: 44 }, ...t.rows.slice(y + 1)] }); }],
    ["more", "右に列を足す", () => { const { t, x } = at(); put({ cols: [...t.cols.slice(0, x + 1), { i: uid().slice(0, 5), w: t.cols[x].w }, ...t.cols.slice(x + 1)] }); }], "-",
    it.rows.length > 1 && ["trash", ui.cell ? "この行を消す" : "最後の行を消す", () => { const { t, y } = at(), g = t.rows[y].i; edit.end(); put({ rows: t.rows.filter(r => r.i !== g), ...cut(t, k => !k.startsWith(`${g}:`)) }); }],
    it.cols.length > 1 && ["trash", ui.cell ? "この列を消す" : "最後の列を消す", () => { const { t, x } = at(), g = t.cols[x].i; edit.end(); put({ cols: t.cols.filter(c => c.i !== g), ...cut(t, k => !k.endsWith(`:${g}`)) }); }], "-",
    [it.head !== 0 ? "check" : "", "1行目を見出しにする", () => put({ head: it.head !== 0 ? 0 : 1 })],
  ]));
  return [x, chip(it.color || "#E9F2FF", "見出しの色", () => swatches(TINT, selected()[0]?.color, c => upd({ color: c })))];
}
function build() {
  const list = selected().filter(i => i.type !== "comment");
  if (!list.length || store.readonly) return null;
  if (list.every(i => i.locked)) return [b("unlock", "固定を外す", () => A.lock(false))];
  const f = list[0], same = list.every(i => i.type === f.type), t = same ? f.type : "mix", out = [], sep = () => out.length && out.at(-1).tagName !== "HR" && out.push(h("hr"));
  const finger = edit.byTouch(), one = list.length === 1;
  if (finger && one && !ui.edit && (EDITABLE.has(t) && t !== "card" || t === "frame")) { out.push(h("button.btn.main", { onclick: () => edit.begin(f.id, { all: t === "frame" }) }, icon("pen"), t === "frame" ? "名前" : "文字")); sep(); }
  if (list.length > 1) {
    out.push(drops("alignl", "そろえる", () => [h("div.seg", {}, [["l", "alignl", "左"], ["c", "alignc", "左右の中央"], ["r", "alignr", "右"], ["t", "alignt", "上"], ["m", "alignm", "上下の中央"], ["b", "alignb", "下"]].map(([k, ic, n]) => opt(n, false, () => A.align(k), icon(ic)))), h("div.seg", {}, opt("横に等間隔", false, () => A.distribute("h"), icon("disth")), opt("縦に等間隔", false, () => A.distribute("v"), icon("distv")))]), b("grid", "きれいに並べる", A.tidy));
    list.every(i => i.g && i.g === f.g) ? out.push(b("group", "グループを解く", A.ungroup, { on: true })) : out.push(b("group", "グループにする（Ctrl+G）", A.group)); sep();
  }
  if (t === "sticky") out.push(chip(f.color, "色", () => swatches(STICKY, selected()[0]?.color, c => upd({ color: c, tc: null }, "sticky"))));
  if (t === "shape") {
    const k = drops(svg(f.kind, 20, 15), "図形の種類", () => h("div.kinds", {}, KINDS.map(([v, n]) => h("button", { title: n, "aria-label": n, "aria-pressed": String(selected()[0]?.kind === v), onclick: () => upd({ kind: v }) }, svg(v)))));
    out.push(k, chip(f.fill, "塗り", () => [h("h3", {}, "塗り"), swatches([...TINT, ...INK], selected()[0]?.fill, c => upd({ fill: c }, "shape"), { none: "塗らない" }), h("div.row", {}, h("span", {}, "濃さ"), h("input", { type: "range", min: 10, max: 100, value: (f.op ?? 1) * 100, "aria-label": "濃さ", oninput(e) { A.patch({ op: +e.target.value === 100 ? null : e.target.value / 100 }); } }))]),
      chip(f.stroke, "線", () => [h("h3", {}, "線"), swatches(INK, selected()[0]?.stroke, c => upd({ stroke: c }, "shape"), { none: "線なし" }), row("太さ", [1, 2, 4, 8].map(w => opt(`太さ ${w}`, (selected()[0]?.sw || 2) === w, () => upd({ sw: w }, "shape"), h("i.bar1", { style: { height: `${w}px` } })))), row("種類", DASHES.map(([v, n, d]) => opt(n, (selected()[0]?.dash || 0) === v, () => upd({ dash: v || null }), lineIcon(d))))], true));
  }
  if (t === "line") {
    const c = () => selected()[0] || f;
    out.push(drops(lineIcon(ROUTES.find(r => r[0] === f.route)?.[2] || ROUTES[0][2]), "線の形", () => [row("形", ROUTES.map(([r, n, d]) => opt(n, c().route === r, () => upd({ route: r }, "line"), lineIcon(d)))), row("種類", DASHES.map(([v, n, d]) => opt(n, (c().dash || 0) === v, () => upd({ dash: v || null }), lineIcon(d)))), row("太さ", [1, 2, 4, 8].map(w => opt(`太さ ${w}`, (c().sw || 2) === w, () => upd({ sw: w }, "line"), h("i.bar1", { style: { height: `${w}px` } }))))]),
      drops(lineIcon(CAPS.find(k => k[0] === (f.sb || "none"))[2]), "線の端", () => [row("始め", CAPS.map(([v, n, d]) => opt(n, (c().sa || "none") === v, () => upd({ sa: v }, "line"), (s => (s.style.transform = "scaleX(-1)", s))(lineIcon(d))))), row("終わり", CAPS.map(([v, n, d]) => opt(n, (c().sb || "none") === v, () => upd({ sb: v }, "line"), lineIcon(d))))]),
      b("swap", "向きを入れ替える", () => store.change(selected().filter(i => i.type === "line").map(i => [i.id, { sa: i.sb || "none", sb: i.sa || "none" }]))),
      chip(f.color, "色", () => swatches(INK, c().color, v => upd({ color: v }, "line"))));
    if (list.length === 1) out.push(b("text", "線に文字を付ける", () => edit.begin(f.id)));
  }
  if (t === "pen") out.push(chip(f.color, "色", () => swatches(INK, selected()[0]?.color, c => upd({ color: c }))), drops("pen", "太さ", () => row("太さ", [1.5, 3, 6, 12, 24].map(w => opt(`太さ ${w}`, selected()[0]?.sw === w, () => upd({ sw: w }), h("i.dot", { style: { width: `${clamp(w, 3, 18)}px`, height: `${clamp(w, 3, 18)}px` } }))))));
  if (t === "text") out.push(chip(f.bg, "背景の色", () => swatches([...TINT, ...STICKY], selected()[0]?.bg, c => upd({ bg: c === "none" ? null : c }), { none: "背景なし" })));
  if (t === "mind" && list.length === 1) { out.push(b("more", "枝を足す（Tab）", () => A.addNode(f.id, "child")), chip(f.bc, "枝の色", () => swatches(INK.filter(c => c !== "#FFFFFF"), selected()[0]?.bc, c => upd({ color: c })))); if (f.many) out.push(b(f.fold ? "next" : "prev", f.fold ? "枝を開く" : "枝をたたむ", () => upd({ fold: f.fold ? null : 1 }))); }
  if (t === "frame" && list.length === 1) out.push(b("play", "ここから発表する", () => on.present("start", f.id)), chip(f.fill || "#FFFFFF", "背景の色", () => swatches(TINT, selected()[0]?.fill || "#FFFFFF", c => upd({ fill: c }), { none: "透明" })), drops("frame", "大きさ", () => h("div.menu", {}, RATIO.map(([n, w, x]) => h("button", { onclick: () => upd({ w, h: x }) }, h("span", {}, n), h("kbd", {}, `${w}×${x}`))))));
  if (t === "card" && list.length === 1) out.push(b("pen", "中身を書く", () => on.card(f.id)));
  if (t === "card") out.push(h("div.seg", {}, Object.entries(STATUS).map(([k, [n]]) => opt(n, list.every(i => (i.st || "todo") === k), () => upd({ st: k })))), chip(f.color || "#007AFF", "帯の色", () => swatches(INK, selected()[0]?.color, c => upd({ color: c }))));
  if (t === "table" && list.length === 1) out.push(...tableBar(f));
  if (t === "image" && list.length === 1) out.push(b("fit", "切り抜く", () => on.crop(f.id)));
  if (t === "image" || t === "mix") out.push(drops("shape", "濃さ", () => h("div.row", {}, h("span", {}, "濃さ"), h("input", { type: "range", min: 10, max: 100, value: (f.op ?? 1) * 100, "aria-label": "濃さ", oninput(e) { A.patch({ op: +e.target.value === 100 ? null : e.target.value / 100 }); } }))));
  if (t === "emoji") out.push(drops("smile", "スタンプを変える", () => emojis(ch => upd({ ch }))));
  if (list.some(styled)) { sep(); out.push(...letters(list.filter(styled))); }
  if (finger && ui.edit) { sep(); out.push(h("button.btn.main", { onclick: () => edit.end() }, "完了")); return out; }
  sep();
  if (t === "sticky") out.push(b("tag", "タグ", tagPop));
  if (["sticky", "text", "shape", "card"].includes(t) && list.length === 1) out.push(b("refs", refsOf(f).length ? "参考資料を開く" : "参考資料を付ける", () => on.refs(f.id, !refsOf(f).length && on.role() !== "owner")));
  if (t === "sticky" && one) out.push(b("why", f.why ? "経緯を開く" : "経緯を書く", () => on.why(f.id, !f.why)));
  if (list.length === 1 && !["line", "pen", "frame"].includes(t)) out.push(drops("smile", "反応を付ける", () => emojis(ch => { A.react(store.get(f.id), ch); closePop(); })));
  if (on.role() === "owner" && list.filter(i => (i.text || "").trim() && ["sticky", "card", "shape", "text"].includes(i.type)).length > 2) out.push(b("ai", "AIで整理する", () => on.side("ai")));
  const m = b("dots", "ほかの操作", () => pop("more", m, () => menu(itemMenu())));
  out.push(m);
  return out;
}
const tagPop = () => pop("tag", bar, () => {
  const add = h("input", { "data-focus": 1, placeholder: "タグを足す", maxlength: 20, "aria-label": "タグ", onkeydown(e) { if (e.key === "Enter" && !e.isComposing && e.target.value.trim()) { const v = e.target.value.trim(); store.change(selected().filter(i => i.type === "sticky").map(i => [i.id, { tags: [...new Set([...(i.tags || []), v])] }])); e.target.value = ""; list(); } } });
  const box = h("div.tags"), known = h("div.tags"), pills = () => [...new Set(selected().flatMap(i => i.tags || []))];
  const list = () => {
    const cur = pills();
    box.replaceChildren(...cur.map(t => h("button.tag", { title: "外す", onclick() { store.change(selected().filter(i => i.tags).map(i => [i.id, { tags: i.tags.filter(x => x !== t) }])); list(); } }, t, icon("close"))));
    known.replaceChildren(...[...new Set([...store.items.values()].flatMap(i => i.tags || []))].filter(t => !cur.includes(t)).slice(0, 12).map(t => h("button.tag.off", { onclick() { store.change(selected().filter(i => i.type === "sticky").map(i => [i.id, { tags: [...(i.tags || []), t] }])); list(); } }, t)));
  };
  list();
  return [add, box, known];
});
export function itemMenu() {
  const list = selected(), one = list.length === 1 && list[0], lk = list.every(i => i.locked), conv = list.some(i => ["sticky", "shape", "card", "text"].includes(i.type));
  if (!list.length) return [
    ["sticky", "付箋を置く", () => setTool("sticky"), "N"], ["import", "貼り付け", () => pasteBtn(), "Ctrl+V"], ["fit", "全体を見る", () => fitAll(), "Shift+1"], ["check", "全部選ぶ", () => A.select(store.sorted.filter(i => !i.locked && i.type !== "comment").map(i => i.id)), "Ctrl+A"], "-", ["grid", "背景", bgDialog]];
  return [
    one?.link && ["link", "リンクを開く", () => openLink(one.link)],
    ["copy", "複製", () => A.duplicate(), "Ctrl+D"], ["front", "いちばん手前へ", () => A.order("front"), "Shift+]"], ["", "1つ手前へ", () => A.order("up"), "]"], ["", "1つ奥へ", () => A.order("down"), "["], ["", "いちばん奥へ", () => A.order("back"), "Shift+["], "-",
    list.length > 1 && (list.every(i => i.g && i.g === list[0].g) ? ["group", "グループを解く", A.ungroup, "Ctrl+Shift+G"] : ["group", "グループにする", A.group, "Ctrl+G"]),
    ["frame", "枠で囲む", A.frameAround], [lk ? "unlock" : "lock", lk ? "固定を外す" : "固定する", () => A.lock(!lk), "Ctrl+Shift+L"],
    one && !["line", "pen", "comment"].includes(one.type) && ["link", one.link ? "リンクを変える" : "リンクを付ける", linkDialog, "Ctrl+K"],
    one && !["line", "pen", "comment", "frame"].includes(one.type) && ["why", one.why ? "経緯を開く" : "経緯を書く", () => on.why(one.id, !one.why)],
    one && !["line", "pen", "comment", "frame"].includes(one.type) && ["refs", refsOf(one).length ? "参考資料を開く" : "参考資料を付ける", () => on.refs(one.id, !refsOf(one).length && on.role() !== "owner")],
    ["pen", "見た目をコピー", A.copyLook, "Ctrl+Alt+C"], ["", "見た目を貼り付け", A.pasteLook, "Ctrl+Alt+V"], conv && "-",
    ...(conv ? [["sticky", "付箋にする", () => A.convert("sticky")], ["shape", "図形にする", () => A.convert("shape")], ["card", "カードにする", () => A.convert("card")], ["text", "文字だけにする", () => A.convert("text")]] : []), "-",
    ["export", "書き出す", () => on.export()], ["trash", "消す", () => A.remove(), "Delete", true]];
}
async function pasteBtn() {
  try {
    const d = new DataTransfer();
    for (const i of await navigator.clipboard.read()) for (const t of i.types) { const b = await i.getType(t); t.startsWith("image/") ? d.items.add(new File([b], "image", { type: t })) : d.setData(t, await b.text()); }
    await A.paste({ clipboardData: d, preventDefault() {} });
  } catch { toast("ここからは貼り付けられませんでした。Ctrl+V を使ってください。"); }
}
export async function linkDialog() {
  const one = selected()[0]; if (!one) return;
  const f = h("input", { value: one.link || "", placeholder: "https://", "aria-label": "リンク先", inputmode: "url" });
  if (await dialog("リンク", h("div.group", {}, f), [["やめる", null], ["付ける", true, "main"]])) A.setLink(f.value.trim());
}
export async function bgDialog() {
  const m = () => store.meta, set = p => { store.change([["meta", p]]); draw(); }, el = h("div"), draw = () => el.replaceChildren(row("模様", [["dot", "点"], ["line", "線"], ["none", "なし"]].map(([v, n]) => opt(n, (m().grid || "dot") === v, () => set({ grid: v })))), h("h3", {}, "色"), swatches(["#F5F5F7", "#FFFFFF", "#FFF9EC", "#EEF6FF", "#F1F8EF", "#F6F1FB"], m().bg || "#F5F5F7", c => set({ bg: c }), { custom: false }));
  draw(); await dialog("ボードの背景", el);
}
export function syncBar() {
  const list = selected();
  const s = list.length > 40 ? `${list.length}|${[...ui.sel].slice(0, 5)}|${list[0].type}` : JSON.stringify(list.map(({ x, y, w, h, z, text, cells, pts, cols, rows, votes, reacts, msgs, ...o }) => [o, rows?.length, cols?.length])) + ui.cell + (edit.byTouch() ? `指${ui.edit || ""}` : "") + (list.filter(i => i.text).length > 2);
  if (s === sig) return;
  sig = s;
  const kids = build();
  bar.replaceChildren(...(kids || []));
  bar.dataset.on = kids ? "1" : "";
}
export function resetBar() { sig = ""; syncBar(); }
onPaint(() => {
  const b0 = selBox(), hide = !bar.dataset.on || !b0 || ui.drag && ui.drag !== "draw" || ui.frame || ui.vote?.on || ui.edit && b0.one?.type === "mind";
  if (bar.hidden !== !!hide) bar.hidden = !!hide;
  if (hide) return;
  const r = around(b0), a = toScreen(r.x, r.y), z = toScreen(r.x + r.w, r.y + r.h), w = bar.offsetWidth, t = bar.offsetHeight;
  const gap = ui.sel.size === 1 && b0.one && b0.one.type !== "line" ? 44 : 18, up = a.y - t - (b0.one?.type === "frame" ? 34 : gap);
  const phone = innerWidth <= 700, l = small.matches ? 8 : 72, low = small.matches ? innerHeight - ($("#tools").offsetTop || innerHeight - 64) + (phone ? 64 : 8) : 12, mid = (n, m) => Math.round(clamp(n - w / 2, l, Math.max(l, m - w - 8)));
  if (phone && ui.edit && edit.byTouch()) { const v = edit.seen(); bar.style.transform = `translate(${mid(v.x + v.w / 2, innerWidth)}px,${Math.round(v.y + 8)}px)`; return; }  // キーボードの上に残る、画面のいちばん上
  let y = up; if (up < 64) y = z.y + gap + 6; if (y + t > innerHeight - low) y = clamp(up, 64, innerHeight - t - low);
  bar.style.transform = `translate(${mid((a.x + z.x) / 2, innerWidth)}px,${Math.round(y)}px)`;
});
