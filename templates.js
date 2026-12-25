// ひな形。部品の並びを返すだけで、置く場所は呼ぶ側が決める。
import { sized } from "./boxes.js";
import { layoutMind } from "./mind.js";
import { drawItem } from "./draw.js";
import { around, lineGeo, union } from "./route.js";
import { uid } from "./util.js";
import { figure, route } from "./figures.js";
import { block, YET } from "./sheet.js";

const Y = "#FFE680", O = "#FFC98A", R = "#FFB5B0", B = "#B4D9FF", G = "#C2EBA2", P = "#D8C8FF";
const make = f => {
  const out = [];
  const put = (type, p) => { const it = { id: uid(), type, z: out.length + 1, ...p }; Object.assign(it, sized(it)); out.push(it); return it.id; };
  f({
    frame: (title, x, y, w, h, fill) => put("frame", { title, x, y, w, h, ...(fill ? { fill } : {}) }),
    note: (text, x, y, color = Y, s = 200, p = {}) => put("sticky", { text, x, y, w: s, h: s, color, ...p }),
    text: (text, x, y, fs = 24, p = {}) => put("text", { text, x, y, w: 10, h: 10, fs, auto: 1, ...p }),
    shape: (kind, text, x, y, w, h, fill = "#FFFFFF", p = {}) => put("shape", { kind, text, x, y, w, h, fill, stroke: "#1D1D1F", sw: 2, ...p }),
    line: (a, b, text, p = {}, sa, sb) => put("line", { a: { id: a, ...(sa ? { side: sa } : {}) }, b: { id: b, ...(sb ? { side: sb } : {}) }, route: "elbow", color: "#1D1D1F", sw: 2, sb: "arrow", ...(text ? { text } : {}), ...p }),
    free: (x1, y1, x2, y2, p = {}) => put("line", { a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, route: "straight", color: "#8E8E93", sw: 2, ...p }),
    card: (text, x, y, p = {}) => put("card", { text, x, y, w: 260, h: 90, st: "todo", color: "#007AFF", ...p }),
    mind: (text, up, p = {}) => put("mind", { text, ...(up ? { up } : { x: 0, y: 0 }), ord: out.length, ...p }),
    put,
  });
  return out;
};
const lanes = (names, w = 480, h = 760) => k => names.forEach(([t, c, hint], i) => {
  const x = i * (w + 24);
  k.frame(t, x, 0, w, h); k.text(t, x + 28, 24, 28, { b: 1 });
  if (hint) k.text(hint, x + 28, 68, 15, { tc: "#6E6E73", auto: 0, w: w - 56 });
  k.note("", x + 28, 120, c); k.note("", x + 252, 120, c);
});
/** 会議のまとめと同じ図を、枠に入れたひな形にする。 */
const framed = (title, draw, bg) => () => block(title, draw, bg).items.map((i, z) => ({ ...i, z: z + 1 }));
const blank = (n, p = {}) => Array.from({ length: n }, () => ({ t: "", color: YET, ...p }));

export const TEMPLATES = [
  ["brain", "アイデア出し", "まず数を出し、あとで似たものを集める", () => make(k => {
    k.frame("アイデア出し", 0, 0, 1240, 820); k.text("テーマ：", 40, 32, 36, { b: 1 }); k.text("1枚に1つ。よしあしは、あとで決める。", 40, 88, 18, { tc: "#6E6E73" });
    [Y, Y, Y, Y, Y, B, B, B, B, B, G, G, G, G, G].forEach((c, i) => k.note("", 40 + (i % 5) * 236, 140 + Math.floor(i / 5) * 220, c));
  })],
  ["kpt", "ふりかえり（KPT）", "続けること・困ったこと・次に試すこと", () => make(lanes([["Keep：続けること", G, "うまくいったこと。次もやる"], ["Problem：困ったこと", R, "うまくいかなかったこと"], ["Try：次に試すこと", B, "Problem への打ち手。だれがやるかも書く"]]))],
  ["kanban", "カンバン", "作業を、進み具合の列に並べる", () => make(k => {
    ["これから", "作業中", "確認待ち", "完了"].forEach((t, i) => { k.frame(t, i * 324, 0, 300, 760, "#F2F2F7"); k.text(t, i * 324 + 20, 18, 22, { b: 1 }); });
    k.card("作業の名前", 20, 72, { desc: "ダブルクリックで、担当や期限を書けます" }); k.card("作業の名前", 20, 210); k.card("作業の名前", 344, 72, { st: "doing" }); k.card("作業の名前", 992, 72, { st: "done", color: "#34C759" });
  })],
  ["mind", "マインドマップ", "中心から枝を広げて、考えを出し切る", () => {
    const l = make(k => { const r = k.mind("テーマ"); for (const [i, t] of ["だれに", "何を", "どうやって", "いつまでに"].entries()) { const n = k.mind(t, r, { side: i > 1 ? -1 : 1 }); k.mind("", n); k.mind("", n); } });
    const m = new Map(l.map(i => [i.id, i])); layoutMind(m); return [...m.values()];
  }],
  ["flow", "流れ図", "手順と分かれ道を線でつなぐ", () => make(k => {
    const a = k.shape("pill", "始まり", 200, 0, 180, 70, "#DDF5E3", { fs: 16 }), b = k.shape("round", "手順1", 200, 140, 180, 90, "#FFFFFF", { fs: 16 }), c = k.shape("diamond", "うまくいった？", 180, 300, 220, 150, "#FFF4C2", { fs: 16 }), d = k.shape("round", "手順2", 200, 530, 180, 90, "#FFFFFF", { fs: 16 }), e = k.shape("round", "やり直す", 520, 330, 180, 90, "#FFE1DF", { fs: 16 }), f = k.shape("pill", "終わり", 200, 690, 180, 70, "#E5E5EA", { fs: 16 });
    k.line(a, b); k.line(b, c); k.line(c, d, "はい"); k.line(c, e, "いいえ"); k.line(e, b, "", {}, "t", "r"); k.line(d, f);
  })],
  ["matrix", "四象限", "2つの軸で並べて、先にやることを決める", () => make(k => {
    k.frame("優先順位", 0, 0, 1100, 900); const s = [["すぐやる", G], ["計画してやる", B], ["空いたらやる", Y], ["やらない", "#E5E5EA"]];
    s.forEach(([t, c], i) => { const x = 110 + (i % 2) * 480, y = 60 + Math.floor(i / 2) * 380; k.shape("rect", "", x, y, 470, 370, "#FAFAFC", { stroke: "#D1D1D6", sw: 1 }); k.text(t, x + 20, y + 14, 22, { b: 1 }); k.note("", x + 20, y + 70, c, 180); });
    k.text("効果 大", 24, 230, 18, { tc: "#6E6E73" }); k.text("効果 小", 24, 610, 18, { tc: "#6E6E73" }); k.text("手間 小", 315, 840, 18, { tc: "#6E6E73" }); k.text("手間 大", 795, 840, 18, { tc: "#6E6E73" });
  })],
  ["venn", "ベン図", "2つの案を比べて、共通にする所と分ける所を決める", framed("ベン図", (s, y) => figure(s, y, { kind: "venn", use: "どこを共通にして、どこを分けるか", a: { name: "案A", items: blank(2, { color: B }) }, b: { name: "案B", items: blank(2, { color: G }) }, both: blank(2) }))],
  ["scale", "両はしの軸", "寄せすぎると困る2つの間で、ちょうどよい所を探す", framed("両はしの軸", (s, y) => figure(s, y, { kind: "scale", use: "どのあたりにするか", left: { name: "左はし（例：短い）", bad: "寄せすぎると困ること" }, right: { name: "右はし（例：長い）", bad: "寄せすぎると困ること" }, items: [15, 50, 85].map(at => ({ ...blank(1)[0], at })) }))],
  ["tree", "問いの分解", "大きな問いを、重ならない小さな問いに分ける", framed("問いの分解", (s, y) => figure(s, y, { kind: "tree", use: "どの枝から手を付けるか", root: "大きな問い", link: "全部に答えれば、元の問いに答えられるように分ける", branches: ["分け方1", "分け方2", "分け方3"].map(name => ({ name, items: blank(2) })) }))],
  ["whys", "なぜを掘る", "起きたことの理由を順にさかのぼり、直す所を見つける", () => make(k => {
    k.frame("なぜを掘る", 0, 0, 1300, 560); k.text("なぜを掘る", 32, 24, 30, { b: 1 }); k.text("「〜だから」と右から左へ読み返して、つながるかを確かめる。人のせいで止めない。", 32, 74, 17, { tc: "#6E6E73" });
    const l = ["起きたこと", "なぜ？", "それはなぜ？", "それはなぜ？", "直せる所"].map((t, i) => { k.text(t, 32 + i * 250, 140, 18, { b: 1 }); return k.note("", 32 + i * 250, 176, i === 0 ? R : i === 4 ? G : Y, 190); });
    l.slice(1).forEach((n, i) => k.line(l[i], n, "", {}, "r", "l")); k.text("確かめた事実", 32, 400, 16, { b: 1, tc: "#6E6E73" }); for (let i = 1; i < 4; i++) k.shape("round", "", 32 + i * 250, 392, 190, 120, "#F7F7FA", { stroke: "none" });
  })],
  ["route", "決めるまでの道のり", "残っていることを、試す順番と決め手に分ける", framed("決めるまでの道のり", (s, y) => route(s, y, { goal: "どこまで決まれば、次へ進めるか", steps: ["いちばん先", "その次", "最後"].map(name => ({ name, do: ["やってみること"], judge: "こうなったら A、こうなったら B", settles: ["決まること"], why: [] })) }), "#F3EFFC")],
  ["swot", "SWOT", "強み・弱み・追い風・向かい風", () => make(k => [["強み", G, "内側のよい点"], ["弱み", R, "内側の足りない点"], ["追い風", B, "外側のよい変化"], ["向かい風", O, "外側の心配"]].forEach(([t, c, n], i) => {
    const x = (i % 2) * 564, y = Math.floor(i / 2) * 424; k.frame(t, x, y, 540, 400); k.text(t, x + 24, y + 20, 26, { b: 1 }); k.text(n, x + 24, y + 60, 15, { tc: "#6E6E73" }); k.note("", x + 24, y + 110, c); k.note("", x + 244, y + 110, c);
  }))],
  ["minutes", "会議のメモ", "議題・決まったこと・やることを分けて残す", () => make(k => {
    k.frame("会議のメモ", 0, 0, 1400, 860); k.text("会議の名前", 40, 32, 36, { b: 1 }); k.text("日付：　　　参加者：", 40, 90, 18, { tc: "#6E6E73" });
    [["話したこと", Y], ["決まったこと", G], ["やること", B], ["まだ決まっていないこと", O]].forEach(([t, c], i) => { const x = 40 + i * 336; k.shape("round", "", x, 140, 312, 680, "#F7F7FA", { stroke: "none" }); k.text(t, x + 20, 158, 21, { b: 1 }); k.note("", x + 56, 210, c); });
  })],
  ["story", "絵コンテ", "絵・動き・音をカットごとに並べる", () => make(k => {
    k.text("絵コンテ", 0, -100, 36, { b: 1 });
    for (let i = 0; i < 8; i++) { const x = (i % 4) * 424, y = Math.floor(i / 4) * 440; k.frame(`カット ${i + 1}`, x, y, 400, 225); const r = () => uid().slice(0, 5), rows = [0, 1, 2].map(() => ({ i: r(), h: 40 })), cols = [{ i: r(), w: 80 }, { i: r(), w: 320 }]; k.put("table", { x, y: y + 233, w: 400, h: 120, rows, cols, head: 0, cells: Object.fromEntries(["動き", "音", "秒数"].map((t, n) => [`${rows[n].i}:${cols[0].i}`, t])) }); }
  })],
  ["plan", "予定表", "作業を週ごとの帯で並べる", () => make(k => {
    k.frame("予定表", 0, 0, 1480, 640); k.text("予定表", 32, 24, 30, { b: 1 });
    ["1週目", "2週目", "3週目", "4週目", "5週目", "6週目"].forEach((t, i) => { const x = 240 + i * 200; k.text(t, x + 70, 90, 16, { b: 1, tc: "#6E6E73" }); k.free(x, 84, x, 600, { color: "#D1D1D6", sw: 1 }); });
    [["企画", 0, 1.5, "#D9EBFF"], ["制作", 1, 3, "#DDF5E3"], ["確認", 3.5, 1, "#FFF4C2"], ["公開", 5, .8, "#FFDDE8"]].forEach(([t, s, n, c], i) => { k.text(t, 40, 152 + i * 110, 20, { b: 1 }); k.shape("round", t, 246 + s * 200, 136 + i * 110, n * 200 - 12, 64, c, { stroke: "none" }); });
  })],
];
/** ひな形の小さな見本。実物と同じ描き方をする。 */
export function preview(items, w, h, bg = "#F5F5F7") {
  const c = document.createElement("canvas"), k = Math.min(devicePixelRatio || 1, 2), x = c.getContext("2d"), get = id => items.find(i => i.id === id);
  c.width = w * k; c.height = h * k; c.style.width = `${w}px`; c.style.height = `${h}px`;
  const b = union(items.map(i => i.type === "line" ? lineGeo(i, get).box : around(i))), z = Math.min((w - 20) / b.w, (h - 20) / b.h);
  x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.setTransform(z * k, 0, 0, z * k, (w - b.w * z) / 2 * k - b.x * z * k, (h - b.h * z) / 2 * k - b.y * z * k);
  for (const i of [...items].sort((a, d) => (a.type !== "frame") - (d.type !== "frame"))) if (!i.hid) drawItem(x, i, { zoom: z, get, plain: true, bg });
  return c;
}
