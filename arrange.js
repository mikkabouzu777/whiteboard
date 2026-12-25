// 会議の整理（organize.py がそろえた中身）を、ボードの部品にして並べる。並べ方の土台は sheet.js、図と道のりは figures.js。
// 左の列がまとめとやること。その右に、話題のまとまりごとの列が並ぶ。枠の中の1行は1つの論点で、左にきまったこと、右に残っていること。
import { figure, route } from "./figures.js";
import { block, cx, DIM, FIRST, FW, G, H, IN, INK, OK, P, phrase, PLAN, RULE, sheet, W, YET } from "./sheet.js";
import { flow } from "./text.js";
import { uid } from "./util.js";

const GX = 48, GY = 104, TOP = 344, TALL = 2700;

// ---- 枠の中身 ----
function gist(s, y, d) {
  if (d.premise.length) y += s.text(d.premise.map(t => "・" + phrase(t, {}, 18, IN - 22).replaceAll("\n", "\n　")).join("\n"), P, y, 18).h + 20;
  return d.decided.length ? y + s.table([["テーマ", "きまったこと"], ...d.decided.map(x => [x.theme, x.items.length > 1 ? x.items.map(t => "・" + phrase(t, {}, 18, IN - 196).replaceAll("\n", "\n　")).join("\n") : x.items[0]])], P, y, IN, 18, [150, IN - 150]).h : y - 20;
}
function tickets(s, y, todos) {
  const w = (IN - G) / 2, who = [...new Set(todos.map(t => t.who))].sort((a, b) => !a - !b), at = [y, y];
  for (const name of who) {
    const c = at[0] <= at[1] ? 0 : 1, x = P + c * (w + G);
    at[c] += s.text(name || "担当がまだ", x, at[c], 20, { b: 1 }, w).h + 8;
    for (const t of todos) if (t.who === name) {
      const it = s.put("card", { text: phrase(t.what, { b: 1 }, 15, w - 34), x, y: at[c], w, h: 90, st: t.st, color: name ? "#7BAFCD" : "#8E8E93", ...(t.note ? { desc: phrase(t.note, {}, 13, w - 34) } : {}), ...(name ? { who: name } : {}), ...(t.due ? { due: t.due } : {}), ...s.why(t.why) });
      at[c] += it.h + 14;
    }
    at[c] += 14;
  }
  return Math.max(...at) - 28;
}
const grid = (s, notes, color, x, y, per) => { notes.forEach((n, i) => s.note(n, color, x + i % per * (W + G), y + Math.floor(i / per) * (H + G))); return Math.ceil(notes.length / per) * (H + G) - G; };
function compared(s, y, c) {
  if (c.title) y += s.text(c.title, P, y, 17, { b: 1 }, IN).h + 10;
  if (c.sketch) y += sketch(s, y, c.sketch) + 18;
  return y + s.table([c.cols, ...c.rows], P, y, IN, 16).h;
}
function points(s, y, d, pics) {
  if (d.lead) y += s.text(d.lead, P, y, 18, {}, IN).h + 14;
  s.text("きまったこと", cx(0), y, 16, { b: 1, tc: DIM }); s.text("まだ決まっていないこと", cx(1), y, 16, { b: 1, tc: DIM }); y += 32;
  for (const r of d.rows) {
    s.shape("rect", P, y, IN, 1, RULE); y += 12;
    y += s.text(r.name, P, y, 20, { b: 1, ...(r.ask ? { ask: r.ask } : {}) }, IN - 60).h + 10;  // 右どなりに、参考資料の印が付く
    if (r.lead) y += s.text(r.lead, P, y - 4, 16, { tc: DIM }, IN).h + 8;
    if (r.done.length || r.open.length) {
      const a = r.done.length ? grid(s, r.done, OK, cx(0), y, 1) : s.text("まだない", cx(0), y + 4, 16, { tc: DIM }).h, b = r.open.length ? grid(s, r.open, YET, cx(1), y, 2) : s.text("残りはない", cx(1), y + 4, 16, { tc: DIM }).h;
      y += Math.max(a, b) + 20;
    }
    for (const id of r.shots) if (pics[id]) y += picture(s, pics[id], cx(1), y, W * 2 + G) + 16;
    if (r.compare) y = compared(s, y, r.compare) + 20;
    if (r.chart) y = figure(s, y, r.chart) + 20;
    y += 4;
  }
  return y - 24;
}
function picture(s, p, x, y, w) {
  const h = Math.round(w * p.h / p.w); s.put("image", { src: p.src, nw: p.w, nh: p.h, x, y, w, h });
  return p.name ? h + 6 + s.text(p.name, x, y + h + 6, 14, { tc: DIM }, w).h : h;
}
function steps(s, y, d, pics) {
  if (d.lead) y += s.text(d.lead, P, y, 18, {}, IN).h + 20;
  let up = null;
  for (const r of d.rows) {
    const name = s.shape("round", P, y, W - 24, 52, INK, { text: phrase(r.name, { b: 1 }, 19, W - 60), fs: 19, b: 1, tc: "#FFFFFF", ...(r.ask ? { ask: r.ask } : {}) });
    if (up) s.put("line", { a: { id: up.id, u: .08, v: 1 }, b: { id: name.id, u: .08, v: 0 }, route: "straight", color: "#8E8E93", sw: 3, sa: "none", sb: "arrow" });
    up = name;
    let h = name.h; if (r.lead) h += 10 + s.text(r.lead, P + 36, y + h + 10, 14, { tc: DIM }, W - 64).h;
    const all = [...r.done.map(n => [n, OK]), ...r.open.map(n => [n, YET])];
    all.forEach(([n, c], i) => s.note(n, c, cx(1 + i % 2), y + Math.floor(i / 2) * (H + G)));
    let q = Math.ceil(all.length / 2) * (H + G) - (all.length ? G : 0);
    for (const id of r.shots) if (pics[id]) q += (q && 16) + picture(s, pics[id], cx(1), y + q + (q && 16), W * 2 + G);
    if (r.compare) { const at = Math.max(h, q) + 16; q = compared(s, y + at, r.compare) - y; }
    if (r.chart) { const at = Math.max(h, q) + 16; q = figure(s, y + at, r.chart) - y; }
    y += Math.max(h, q) + 34;
  }
  return y - 34;
}

// ---- 見取り図 ----
const PAINT = { gray: "#D1D1D6", dark: "#8E8E93", brown: "#C07A3E", orange: "#FF9D5C", green: "#8FCB5E", blue: "#B4D9FF", white: "#FFFFFF" };
const over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** 形を描き、番号と名前を、ほかの物にいちばん重ならない所へ添える。使った高さを返す。 */
function sketch(s, y, d) {
  const gap = 28, k = Math.min(1, (IN - gap * (d.views.length - 1)) / d.views.reduce((a, v) => a + v.w, 0)), g = uid();
  let x = P, tall = 0;
  const from = s.out.length;
  for (const v of d.views) {
    const X = x, Y = y + (v.name ? 28 : 0) + 20, area = { x: X, y: Y - 20, w: v.w * k, h: v.h * k + 44 }, busy = [], thin = [], named = [];
    if (v.name) s.text(v.name, X, y, 16, { b: 1, tc: DIM });
    for (const i of v.items) if (i.k !== "span") {
      const b = { x: X + i.x * k, y: Y + i.y * k, w: i.w * k, h: i.h * k }, fill = PAINT[i.c] || PAINT.gray, line = i.c === "white" ? { stroke: "#8E8E93", sw: 2 } : {};
      if (i.k === "person") { const r = Math.min(b.w, b.h * .34); s.shape("ellipse", b.x + (b.w - r) / 2, b.y, r, r, fill, line); s.shape("round", b.x, b.y + r + 2, b.w, b.h - r - 2, fill, line); }
      else s.shape({ box: "rect", round: "round", circle: "ellipse" }[i.k], b.x, b.y, b.w, b.h, fill, line);
      (b.w * b.h > area.w * area.h * .3 ? thin : busy).push(b); if (i.name) named.push([i.name, b, i.k]);
    }
    for (const i of v.items) if (i.k === "span") {
      const a = { x: X + i.x * k, y: Y + i.y * k }, b = { x: X + i.x2 * k, y: Y + i.y2 * k };
      s.put("line", { a, b, route: "straight", color: "#D2451E", sw: 3, sa: "arrow", sb: "arrow" });
      const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, n = { x: (a.y - b.y) / l * 24, y: (b.x - a.x) / l * 24 }, at = (p, r = 15) => ({ x: p.x - r, y: p.y - r, w: r * 2, h: r * 2 });
      const spots = [...(l >= 84 ? [m] : []), { x: m.x - n.x, y: m.y - n.y }, { x: m.x + n.x, y: m.y + n.y }], cost = p => busy.reduce((q, r) => q + over(at(p), r), 0) + (p.y < area.y ? 400 : 0);
      const p = spots.reduce((q, r) => cost(r) < cost(q) - 40 ? r : q);
      s.shape("ellipse", p.x - 15, p.y - 15, 30, 30, INK, { text: String(i.n), fs: 13, b: 1, tc: "#FFFFFF" });
      busy.push(at(p), { x: Math.min(a.x, b.x) - 4, y: Math.min(a.y, b.y) - 4, w: Math.abs(a.x - b.x) + 8, h: Math.abs(a.y - b.y) + 8 });
    }
    for (const [name, b, kind] of named) {
      const f = flow(name, {}, 14, Infinity), w = f.w + 4, h = f.h, mid = b.x + (b.w - w) / 2, side = b.y + (b.h - h) / 2;
      const inside = kind !== "person" && w + 10 < b.w && h + 4 < b.h ? [[mid, side], [mid, b.y + 3], [mid, b.y + b.h - h - 3]] : [];
      const spots = [...inside.map(p => [...p, 1]), [mid, b.y + b.h + 4], [mid, b.y - h - 3], [b.x + b.w + 6, side], [b.x - w - 6, side]].map(([x, y, own], n) => {
        const r = { x: Math.min(Math.max(x, X - 4), X + area.w - w + 4), y, w, h };
        const hit = busy.reduce((q, o) => q + (own && o === b ? 0 : over(r, o)), 0) + (r.y < area.y || r.y + h > area.y + area.h ? 600 : 0);
        return [hit + n * 6, r];
      }).sort((p, q) => p[0] - q[0]);
      const r = spots[0][1]; s.text(name, r.x + 1, r.y, 14, { tc: "#3A3A3C" }); busy.push(r);
    }
    x += v.w * k + gap; tall = Math.max(tall, Y - y + v.h * k + 24);
  }
  for (const i of s.out.slice(from)) i.g = g;  // 図は、1つのまとまりとして動く
  return tall;
}

// ---- 全体 ----
/** 順番を変えずに n 列に分けたときの、いちばん長い列が最も短くなる分け方。 */
function split(list, n) {
  const size = l => l.reduce((a, b) => a + b.h + GY, -GY);
  if (n <= 1 || list.length <= 1) return [list];
  let best = null;
  for (let i = 1; i <= list.length - n + 1; i++) { const r = [list.slice(0, i), ...split(list.slice(i), n - 1)], m = Math.max(...r.map(size)); if (!best || m < best.m) best = { r, m }; }
  return best.r;
}
const DAY = "日月火水木金土";
/** d は整理した中身、pics はスクショの番号 → {src,w,h,name}。左上を 0,0 とした部品の並びと、全体の大きさを返す。 */
export function arrange(d, { pics = {}, live = false } = {}) {
  let n = 0;
  const no = t => `${++n} ${t}`, left = [], groups = [];
  if (d.premise.length || d.decided.length) left.push(block(no(d.premise.length && d.decided.length ? "前提と、きまったこと" : d.decided.length ? "きまったこと" : "前提"), (s, y) => gist(s, y, d), "#D5E0EE"));
  if (d.todos.length) left.push(block(no("やること"), (s, y) => tickets(s, y, d.todos), "#DDEDE4"));
  if (d.first.notes.length) left.push(block(no(d.first.title), (s, y) => y + grid(s, d.first.notes, FIRST, P, y, 3)));
  if (d.route) left.push(block(no("決めるまでの道のり（提案）"), (s, y) => route(s, y, d.route, "会議で出た話ではなく、残っていることから考えた提案です。"), "#F3EFFC"));
  if (left.length) groups.push({ title: ["まとめ", d.todos.length && "やること"].filter(Boolean).join("・"), cols: [left] });
  for (const c of d.chapters) {
    const lead = (s, y, x) => x.lead ? y + s.text(x.lead, P, y, 18, {}, IN).h + 16 : y;
    const list = c.sections.map(x => block(no(x.title), (s, y) => x.kind === "flow" ? steps(s, y, x, pics) : x.kind === "compare" ? compared(s, lead(s, y, x), x.compare) : x.kind === "chart" ? figure(s, lead(s, y, x), x.chart, x.title) : points(s, y, x, pics), "#FFFFFF", x.ask));
    let cols; for (let k = 1; k <= list.length; k++) { cols = split(list, k); if (Math.max(...cols.map(l => l.reduce((a, b) => a + b.h + GY, -GY))) <= TALL) break; }
    groups.push({ title: c.title, cols });
  }
  const s = sheet(), wide = groups.reduce((a, g) => a + g.cols.length, 0) * (FW + GX) - GX;
  const big = s.text(d.title || "会議のまとめ", 0, 0, 46, { b: 1 }), date = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d.date || ""), when = date ? `${date[1]}/${+date[2]}/${+date[3]}（${DAY[new Date(+date[1], date[2] - 1, +date[3]).getDay()]}）` : "";
  s.text([when, d.people.join("・"), live && "会議の途中まで"].filter(Boolean).join("　") || "　", 0, 70, 20, { tc: DIM });
  const say = d.lead ? s.text(d.lead, 0, 108, 26, { b: 1 }, Math.max(wide, 900)).h : 0, base = Math.max(TOP, 108 + say + 200);
  const has = c => groups.some(g => g.cols.flat().some(b => b.items.some(i => i.type === "sticky" && i.color === c)));
  let kx = Math.max(big.w + 70, 560);
  for (const [c, t] of [[FIRST, d.first.title], [YET, "まだ決まっていない"], [OK, "きまった"], [PLAN, "提案"]]) if (has(c)) { s.shape("rect", kx, 24, 30, 30, c, { stroke: RULE, sw: 1 }); kx += 40 + s.text(t, kx + 40, 27, 20).w + 34; }
  let x = 0, low = 0;
  groups.forEach((g, i) => {
    const w = g.cols.length * (FW + GX) - GX;
    s.text(`${String.fromCharCode(65 + i)}　${g.title}`, x, base - 172, 32, { b: 1 }); s.shape("rect", x, base - 118, w, 4, INK);  // 引いて見たときの枠の名前と、重ならない高さ
    for (const col of g.cols) {
      let y = base;
      for (const b of col) {
        for (const it of b.items) { if (it.x != null) { it.x += x; it.y += y; } for (const e of ["a", "b"]) if (it.type === "line" && !it[e].id) it[e] = { x: it[e].x + x, y: it[e].y + y }; s.out.push(it); }
        y += b.h + GY;
      }
      low = Math.max(low, y - GY); x += FW + GX;
    }
  });
  s.out.forEach((it, z) => { it.z = z; });
  return { items: s.out, w: Math.max(wide, kx - 34, big.w), h: Math.max(low, 108 + say) };
}
