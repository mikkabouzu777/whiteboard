// 考えを整理する図（ベン図・四象限・両はしの軸・問いの分解）と、決めるまでの道のり。会議のまとめ・選んだ付箋の整理・ひな形で、同じ描き方をする。
// どれを使うかと、使ってよいかは thinking.py が決める。ここは、枠の内側の幅（IN）に収めて描き、下の端を返す。
import { cx, DIM, G, IN, INK, OK, P, phrase, PLAN, W, YET } from "./sheet.js";
import { uid } from "./util.js";

const GRAY = "#8E8E93";
const put = (s, n, x, y, w, h) => s.note(n, n.color || { done: OK, open: YET }[n.st] || "#FFFFFF", x, y, w, h);
const mid = (s, t, x, y, fs, p, w) => s.text(t, x - 5, y, fs, { al: "c", ...p }, w), end = (s, t, x, y, fs, p, w) => s.text(t, x - 10, y, fs, { al: "r", ...p }, w);
/** 図の下地は、1つのまとまりとして動く。上の付箋は、1枚ずつ動かせる。 */
const base = (s, draw) => { const g = uid(), n = s.out.length, r = draw(); for (const i of s.out.slice(n)) i.g = g; return r; };

function venn(s, y, c) {
  const cols = [c.a.items, c.both, c.b.items], w = 156, h = cols.some(l => l.length > 3) ? 82 : 96, g = 12, at = [140, IN / 2, IN - 140], tall = n => n * (h + g) - g, r = 250;
  const ry = Math.max(150, Math.max(tall(cols[0].length), tall(cols[2].length)) / 1.318 + 14, tall(cols[1].length) / 1.156 + 14);  // 付箋の角が、輪からはみ出さない高さ
  const top = base(s, () => {
    const t = Math.max(mid(s, c.a.name, P + at[0], y, 18, { b: 1 }, 220).h, mid(s, "どちらにも", P + at[1], y, 16, { b: 1, tc: DIM }, 160).h, mid(s, c.b.name, P + at[2], y, 18, { b: 1 }, 220).h) + 10;
    for (const [x, fill] of [[P, "#D9E6F5"], [P + IN - r * 2, "#DDEFD6"]]) s.shape("ellipse", x, y + t, r * 2, ry * 2, fill, { op: .55 });
    for (const x of [P, P + IN - r * 2]) s.shape("ellipse", x, y + t, r * 2, ry * 2, "none", { stroke: GRAY, sw: 2 });
    return y + t;
  });
  cols.forEach((l, i) => l.forEach((n, k) => put(s, n, P + at[i] - w / 2, top + ry - tall(l.length) / 2 + k * (h + g), w, h)));
  return top + ry * 2;
}
function quad(s, y, c) {
  const w = 148, h = 92, g = 12, side = 96, x0 = P + side, cw = (IN - side) / 2, named = c.names.some(Boolean) ? 34 : 10;
  const tall = i => Math.max(130, named + Math.ceil(c.cells[i].length / 2) * (h + g) + 2), hs = [Math.max(tall(0), tall(1)), Math.max(tall(2), tall(3))], low = y + hs[0] + hs[1], spot = i => ({ x: x0 + i % 2 * cw, y: y + (i > 1 ? hs[0] : 0) });
  const foot = base(s, () => {
    for (let i = 0; i < 4; i++) { const p = spot(i), aim = c.aim === i; s.shape("rect", p.x, p.y, cw, hs[i > 1 ? 1 : 0], aim ? "#E3F3DA" : "#FAFAFC", { stroke: "#D1D1D6", sw: 1 }); if (c.names[i]) s.text(c.names[i], p.x + 12, p.y + 8, 15, { b: 1, tc: aim ? INK : DIM }, cw - 24); }
    s.put("line", { a: { x: x0 - 8, y: low + 8 }, b: { x: x0 - 8, y: y - 2 }, route: "straight", color: INK, sw: 2, sa: "none", sb: "arrow" }); s.put("line", { a: { x: x0 - 8, y: low + 8 }, b: { x: P + IN, y: low + 8 }, route: "straight", color: INK, sw: 2, sa: "none", sb: "arrow" });
    end(s, c.y.high, x0 - 18, y, 15, { b: 1 }, side - 22); const b = end(s, c.y.low, x0 - 18, y, 15, { b: 1 }, side - 22); b.y = low - b.h;
    return low + 18 + Math.max(s.text(c.x.low, x0, low + 18, 15, { b: 1 }, cw - 20).h, end(s, c.x.high, P + IN, low + 18, 15, { b: 1 }, cw - 20).h);
  });
  c.cells.forEach((l, i) => l.forEach((n, k) => { const p = spot(i); put(s, n, p.x + 10 + k % 2 * (w + g), p.y + named + Math.floor(k / 2) * (h + g), w, h); }));
  return foot;
}
function scale(s, y, c) {
  const l = [...c.items].sort((a, b) => a.at - b.at), g = 10, w = l.length > 4 ? 142 : 156, h = 110, want = l.map(n => P + n.at / 100 * (IN - w)), x = [];
  want.forEach((v, i) => { x[i] = i ? Math.max(v, x[i - 1] + w + g) : v; });
  for (let i = l.length - 1, max = P + IN - w; i >= 0; i--) { x[i] = Math.min(x[i], max); max = x[i] - w - g; }  // 重なる分は、左右へ少しずつずらす
  const dots = [], line = base(s, () => {
    const a = s.text(c.left.name, P, y, 18, { b: 1 }, IN / 2 - 30), b = end(s, c.right.name, P + IN, y, 18, { b: 1 }, IN / 2 - 30), t = y + Math.max(a.h, b.h) + 4;
    const at = t + Math.max(c.left.bad ? s.text(c.left.bad, P, t, 15, { tc: DIM }, IN / 2 - 40).h : 0, c.right.bad ? end(s, c.right.bad, P + IN, t, 15, { tc: DIM }, IN / 2 - 40).h : 0) + 22;
    s.put("line", { a: { x: P, y: at }, b: { x: P + IN, y: at }, route: "straight", color: INK, sw: 3, sa: "arrow", sb: "arrow" });
    want.forEach(v => dots.push(s.shape("ellipse", v + w / 2 - 7, at - 7, 14, 14, INK)));
    return at;
  });
  l.forEach((n, i) => { const it = put(s, n, x[i], line + 40, w, h); s.put("line", { a: { id: dots[i].id, u: .5, v: 1 }, b: { id: it.id, u: .5, v: 0 }, route: "straight", color: GRAY, sw: 2, sa: "none", sb: "none" }); });
  return line + 40 + h;
}
function tree(s, y, c) {
  const w = 166, h = 88, g = 12, bw = 146, bx = P + 220, ix = P + IN - w * 2 - g, rows = [];
  if (c.link) y += s.text(c.link, P, y, 15, { tc: DIM }, IN).h + 10;
  let at = y;
  for (const b of c.branches) {
    const box = s.shape("round", bx, at, bw, 56, "#FFFFFF", { text: phrase(b.name, { b: 1 }, 16, bw - 28), fs: 16, b: 1, stroke: INK, sw: 2 }), n = b.items.length, tall = Math.max(box.h, Math.ceil(n / 2) * (h + g) - g);
    box.y = at + (tall - box.h) / 2;
    b.items.forEach((i, k) => put(s, i, ix + k % 2 * (w + g), at + Math.floor(k / 2) * (h + g), w, h));
    if (!n) s.text("（話に出ていない）", ix, at + tall / 2 - 11, 15, { tc: DIM });
    rows.push(box); at += tall + 24;
  }
  const root = s.shape("round", P, y, 160, 64, INK, { text: phrase(c.root, { b: 1 }, 17, 132), fs: 17, b: 1, tc: "#FFFFFF" });
  root.y = (rows[0].y + rows[0].h / 2 + rows.at(-1).y + rows.at(-1).h / 2) / 2 - root.h / 2;
  for (const b of rows) s.put("line", { a: { id: root.id, side: "r" }, b: { id: b.id, side: "l" }, route: "elbow", color: GRAY, sw: 2, sa: "none", sb: "none" });
  return at - 24;
}
const DRAW = { venn, quad, scale, tree };
/** 図を1つ描く。上に題と、この図で何を決めやすくなるかを添える。said は、もう枠に書いてある題。 */
export function figure(s, y, c, said = "") {
  if (c.title && c.title !== said) y += s.text(c.title, P, y, 18, { b: 1 }, IN).h + 4;
  if (c.use) y += s.text(c.use, P, y, 16, { tc: DIM }, IN).h;
  return DRAW[c.kind](s, y + (c.use || c.title && c.title !== said ? 16 : 0), c);
}

/** 決めるまでの道のり。会議で出た話と見分けられるように、付箋を紫にする。 */
export function route(s, y, d, about = "") {
  if (about) y += s.text(about, P, y, 15, { tc: DIM }, IN).h + 12;
  if (d.goal) y += s.text(`目指す所：${d.goal}`, P, y, 18, { b: 1 }, IN).h + 18;
  let up = null;
  d.steps.forEach((x, i) => {
    const name = s.shape("round", P, y, W - 24, 52, INK, { text: phrase(`${i + 1}　${x.name}`, { b: 1 }, 18, W - 56), fs: 18, b: 1, tc: "#FFFFFF" }), wide = W * 2 + G;
    if (up) s.put("line", { a: { id: up.id, u: .08, v: 1 }, b: { id: name.id, u: .08, v: 0 }, route: "straight", color: GRAY, sw: 3, sa: "none", sb: "arrow" });
    up = name;
    let l = name.h, r = 0;
    if (x.settles.length) l += 12 + s.text(["これで決まること", ...x.settles.map(t => "・" + phrase(t, {}, 15, W - 90).replaceAll("\n", "\n　"))].join("\n"), P + 36, y + l + 12, 15, { tc: DIM }).h;
    x.do.forEach((t, k) => { r = Math.max(r, s.note({ t, why: k ? [] : x.why }, PLAN, cx(1 + k), y, W, 132).h); });
    if (x.judge) r += 10 + s.text("決め手：" + x.judge, cx(1), y + r + 10, 16, {}, wide).h;
    y += Math.max(l, r) + 34;
  });
  return y - 34;
}
