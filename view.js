// 画面。どこを見ているかを持ち、部品の面と、選んだ印などの面を別々に描く。
import { $, clamp } from "./util.js";
import { drawItem, MARKS, pinBox, reactions, VOTABLE, whenPic } from "./draw.js";
import { around, lineGeo, nearLine, sides, spin, union } from "./route.js";
export { union };
import { shapePath } from "./shapes.js";
import { textBox } from "./boxes.js";

export const cam = { x: -innerWidth / 2, y: -innerHeight / 2, z: 1 };
export const ui = { sel: new Set(), tool: "select", edit: null, cell: null, guides: [], box: null, ghost: null, peers: new Map(), lasers: new Map(), hover: null, dots: null, frame: null, showDone: false, vote: null, uid: "", drag: null, over: null, why: null };
export let store;
const main = $("#main"), over = $("#over"), mctx = main.getContext("2d"), octx = over.getContext("2d");
let dpr = 1, W = 0, H = 0, need = 0, hooks = [];
export const onPaint = f => hooks.push(f);
export const dirty = (n = 3) => { if (!need) requestAnimationFrame(frame); need |= n; };
export const setStore = s => { store = s; };
export const BG = "#F5F5F7";

export const toWorld = (x, y) => ({ x: x / cam.z + cam.x, y: y / cam.z + cam.y });
export const toScreen = (x, y) => ({ x: (x - cam.x) * cam.z, y: (y - cam.y) * cam.z });
export const viewBox = () => ({ x: cam.x, y: cam.y, w: W / cam.z, h: H / cam.z });
export const box = it => it.type === "line" ? lineGeo(it, store.get).box : it.type === "comment" ? pinBox(it, store.get, cam.z) : around(it);
export const cross = (a, b) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
export const holds = (a, b) => b.x >= a.x - .5 && b.y >= a.y - .5 && b.x + b.w <= a.x + a.w + .5 && b.y + b.h <= a.y + a.h + .5;
export const selected = () => [...ui.sel].map(store?.get).filter(Boolean);

function size() {
  dpr = devicePixelRatio || 1; W = innerWidth; H = innerHeight;
  // 100vh は、スマホではアドレス欄の分だけ長い。絵が縦に伸びて、押した所とずれるので、見えている大きさに合わせる
  for (const c of [main, over]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.width = `${W}px`; c.style.height = `${H}px`; }
  dirty();
}
addEventListener("resize", size);
size();
whenPic(() => dirty(1));

// ---- 見る場所 ----
let fly = 0;
export const onMove = [];
export function look(x, y, z, by = "me") { if (![x, y, z].every(Number.isFinite)) return; cam.x = x; cam.y = y; cam.z = clamp(z, .02, 8); dirty(); for (const f of onMove) f(by); }
/** なめらかに動いている途中なら、そこで止める。指の動きと取り合いになると、行き先がずれる。 */
export const halt = () => cancelAnimationFrame(fly);
export function zoomAt(sx, sy, k) { cancelAnimationFrame(fly); const p = toWorld(sx, sy), z = clamp(cam.z * k, .02, 8); look(p.x - sx / z, p.y - sy / z, z); }
export function goto(r, { pad = 80, max = 1.5, ms = 320, by = "me", full = false } = {}) {
  const inset = full ? { l: 0, t: 0, r: 0, b: 0 }   : W <= 700 ? { l: 0, t: 56, r: 0, b: 110 } : { l: 70, t: 56, r: document.body.classList.contains("sided") ? 332 : 0, b: 40 }, w = W - inset.l - inset.r, h = H - inset.t - inset.b;
  const z = clamp(Math.min((w - pad * 2) / (r.w || 1), (h - pad * 2) / (r.h || 1)), .02, max);
  const to = { x: r.x + r.w / 2 - (inset.l + w / 2) / z, y: r.y + r.h / 2 - (inset.t + h / 2) / z, z };
  glide(to, ms, by);
}
/** いまの見え方から to まで、なめらかに動かす。 */
export function glide(to, ms = 320, by = "me") {
  const a = { ...cam }, t0 = performance.now();
  cancelAnimationFrame(fly);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) ms = 0;
  if (!ms) return look(to.x, to.y, to.z, by);
  // 真ん中の点と倍率を別々に動かすと、途中で行き過ぎない
  const c0 = { x: a.x + W / 2 / a.z, y: a.y + H / 2 / a.z }, c1 = { x: to.x + W / 2 / to.z, y: to.y + H / 2 / to.z };
  const run = t => {
    const k = clamp((t - t0) / ms, 0, 1), e = 1 - (1 - k) ** 3, zz = a.z * (to.z / a.z) ** e;
    look(c0.x + (c1.x - c0.x) * e - W / 2 / zz, c0.y + (c1.y - c0.y) * e - H / 2 / zz, zz, by);
    if (k < 1) fly = requestAnimationFrame(run);
  };
  fly = requestAnimationFrame(run);
}
export const everything = () => union(store.sorted.filter(i => i.type !== "comment" || !i.done).map(box).filter(b => Number.isFinite(b.x + b.y + b.w + b.h)));
export const fitAll = o => { const r = everything(); if (r) goto(r, { max: 1, ...o }); else look(-W / 2, -H / 2, 1); };

// ---- 当たり判定 ----
const probe = document.createElement("canvas").getContext("2d");
export const local = (it, p) => { const q = spin(p.x, p.y, it.x + it.w / 2, it.y + it.h / 2, -(it.r || 0)); return { x: q.x - it.x, y: q.y - it.y }; };
export function hits(it, p, tol = 6 / cam.z) {
  if (it.type === "comment") { if (it.done && !ui.showDone) return false; const b = pinBox(it, store.get, cam.z); return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h; }
  if (it.type === "line") {
    const g = lineGeo(it, store.get), b = it.text && textBox(it, null, store.get);
    return b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h || nearLine(g.pts, p.x, p.y) <= tol + (it.sw || 2) / 2;
  }
  const q = local(it, p), { w, h } = it;
  if (it.type === "frame") {
    const t = 22 / cam.z, inside = q.x >= -tol && q.y >= -tol && q.x <= w + tol && q.y <= h + tol;
    return q.x >= 0 && q.x <= Math.min(w, 260 / cam.z) && q.y >= -t && q.y <= 0 || inside && (q.x <= tol || q.y <= tol || q.x >= w - tol || q.y >= h - tol);
  }
  if (it.type === "pen") {
    if (q.x < -tol - it.sw || q.y < -tol - it.sw || q.x > w + tol + it.sw || q.y > h + tol + it.sw) return false;
    const sx = w / (it.ow || 1) || 1, sy = h / (it.oh || 1) || 1, pts = [];
    for (let i = 0; i < it.pts.length; i += 2) pts.push({ x: it.pts[i] * sx, y: it.pts[i + 1] * sy });
    if (pts.length < 2) pts.push(pts[0]);
    return nearLine(pts, q.x, q.y) <= tol + it.sw / 2;
  }
  if (q.x < 0 || q.y < 0 || q.x > w || q.y > h) return false;
  return it.type !== "shape" || probe.isPointInPath(shapePath(it.kind, w, h).path, q.x, q.y);
}
export function hitAt(p, ok = () => true) {
  const s = store.sorted;
  for (let i = s.length - 1; i >= 0; i--) if (ok(s[i]) && hits(s[i], p)) return s[i];
  return null;
}
/** そこに見えている印と、その部品。tol は、印のまわりの余り。 */
export function markAt(p, tol = 0) {
  const s = store.sorted;
  for (let i = s.length - 1; i >= 0; i--) {
    const it = s[i];
    for (const k in MARKS) if (MARKS[k].has(it, cam.z)) { const b = MARKS[k].box(it, cam.z), q = local(it, p); if (q.x >= b.x - tol && q.x <= b.x + b.w + tol && q.y >= b.y - tol && q.y <= b.y + b.h + tol) return { k, it }; }
    if (it.type !== "frame" && hits(it, p, 0)) return null;
  }
  return null;
}
export const frameAt = p => { const s = store.sorted; for (let i = s.length - 1; i >= 0; i--) if (s[i].type === "frame") { const q = local(s[i], p); if (q.x >= 0 && q.y >= 0 && q.x <= s[i].w && q.y <= s[i].h) return s[i]; } return null; };
export function reactAt(it, p) { const q = local(it, p); return reactions(it).find(r => q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h); }

// ---- 選んだ印 ----
/** 選んだ物を囲む箱。1つだけなら、回した向きのまま。 */
export function selBox() {
  const list = selected().filter(i => i.type !== "comment");
  if (!list.length) return null;
  if (list.length === 1 && list[0].type !== "line") { const i = list[0]; return { x: i.x, y: i.y, w: i.w, h: i.h, r: i.r || 0, one: i }; }
  return { ...union(list.map(box)), r: 0, one: list.length === 1 ? list[0] : null };
}
const corner = [["nw", 0, 0], ["ne", 1, 0], ["se", 1, 1], ["sw", 0, 1]], edge = [["n", .5, 0], ["e", 1, .5], ["s", .5, 1], ["w", 0, .5]];
export function handles(b = selBox()) {
  if (!b || store.readonly || ui.edit) return [];
  const list = selected();
  if (list.some(i => i.locked)) return [];
  const t = b.one?.type;
  if (t === "line") { const g = lineGeo(b.one, store.get); return [["a", g.p], ["b", g.q]].map(([k, p]) => ({ k, ...toScreen(p.x, p.y), dot: true })); }
  if (t === "mind" || !b.one && list.every(i => i.type === "mind")) return [];
  const set = t === "text" ? [...corner, edge[1], edge[3]] : t === "card" || t === "table" ? [edge[1], edge[3]] : t === "shape" || t === "frame" || t === "pen" || t === "sticky" ? [...corner, ...edge] : corner;
  const small = Math.min(b.w, b.h) * cam.z < 28;
  const at = (u, v) => { const p = spin(b.x + u * b.w, b.y + v * b.h, b.x + b.w / 2, b.y + b.h / 2, b.r); return toScreen(p.x, p.y); };
  const out = set.filter(s => !small || s[0].length === 2 || t === "card" || t === "table").map(([k, u, v]) => ({ k, u, v, ...at(u, v), edge: k.length === 1 }));
  if (b.one && t !== "frame" && t !== "table" && t !== "card") {
    const p = at(0, 1), a = (b.r || 0) * Math.PI / 180;
    out.push({ k: "rot", x: p.x - 20 * Math.cos(a) - 20 * Math.sin(a), y: p.y - 20 * Math.sin(a) + 20 * Math.cos(a) });
  }
  return out;
}
export const handleAt = (x, y, r = 9) => { let best = null, d = r; for (const k of handles()) { const l = Math.hypot(k.x - x, k.y - y) - (k.edge ? 2 : 0); if (l < d) { d = l; best = k; } } return best; };

/** 線を引き出せる点。選んだ部品の外側に出す。 */
export const CONNECT = new Set(["sticky", "shape", "text", "image", "card", "table", "emoji"]);
export function connectDots() {
  if (ui.tool !== "select" || ui.sel.size !== 1 || ui.edit || store.readonly || ui.drag || ui.vote?.on) return [];
  const it = selected()[0];
  if (!it || !CONNECT.has(it.type) || it.locked) return [];
  return sides(it).map(s => { const p = toScreen(s.x, s.y); return { side: s.side, x: p.x + s.d.x * 26, y: p.y + s.d.y * 26, d: s.d }; });
}

// ---- 描く ----
function grid(ctx) {
  const kind = store.meta.grid || "dot";
  if (kind === "none") return;
  let step = 24;
  while (step * cam.z < 16) step *= 2;
  const s = step * cam.z, x0 = ((-cam.x * cam.z) % s + s) % s, y0 = ((-cam.y * cam.z) % s + s) % s;
  ctx.beginPath();
  if (kind === "line") {
    for (let x = x0; x < W; x += s) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let y = y0; y < H; y += s) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.strokeStyle = "#E3E3E8"; ctx.lineWidth = 1; ctx.stroke();
  } else {
    const r = clamp(cam.z, .8, 1.4);
    for (let x = x0; x < W; x += s) for (let y = y0; y < H; y += s) ctx.rect(x - r / 2, y - r / 2, r, r);
    ctx.fillStyle = "#B9B9C0"; ctx.fill();
  }
}
function paintMain() {
  const c = mctx, z = cam.z * dpr;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bg = store.meta.bg || BG;
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  grid(c);
  c.setTransform(z, 0, 0, z, -cam.x * z, -cam.y * z);
  const v = viewBox(), env = { zoom: cam.z, get: store.get, edit: ui.edit, cell: ui.cell, vote: ui.vote, uid: ui.uid, showDone: ui.showDone, sel: ui.sel, why: ui.why, bg };
  for (const it of store.sorted) {
    const b = box(it), m = it.type === "mind" ? 500 : 40 / cam.z;
    if (b.x > v.x + v.w + m || b.y > v.y + v.h + m || b.x + b.w < v.x - m || b.y + b.h < v.y - m) continue;
    if (Math.max(b.w, b.h) * cam.z < 1.5) continue;
    drawItem(c, it, env);
  }
}
const outline = (c, it, color, lw, grow = 0) => {
  c.strokeStyle = color; c.lineWidth = lw; c.setLineDash([]);
  if (it.type === "comment") return;
  if (it.type === "line") {
    const g = lineGeo(it, store.get);
    c.beginPath(); g.pts.forEach((p, i) => { const s = toScreen(p.x, p.y); c[i ? "lineTo" : "moveTo"](s.x, s.y); });
    c.globalAlpha = .35; c.lineWidth = 6; c.stroke(); c.globalAlpha = 1; return;
  }
  const m = toScreen(it.x + it.w / 2, it.y + it.h / 2), w = it.w * cam.z + grow * 2, h = it.h * cam.z + grow * 2;
  c.save(); c.translate(m.x, m.y); c.rotate((it.r || 0) * Math.PI / 180); c.strokeRect(-w / 2, -h / 2, w, h); c.restore();
};
function paintOver() {
  const c = octx, blue = "#007AFF";
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  if (ui.frame) {  // 発表中は、枠の外を暗くする
    const f = store.get(ui.frame);
    if (f) { const a = toScreen(f.x, f.y); c.fillStyle = "#1D1D1F"; c.beginPath(); c.rect(0, 0, W, H); c.rect(a.x, a.y, f.w * cam.z, f.h * cam.z); c.fill("evenodd"); }
  }
  for (const p of ui.peers.values()) for (const id of p.sel || []) { const it = store.get(id); if (it && !it.hid) outline(c, it, p.color, 2, 2); }
  if (ui.over) { const it = store.get(ui.over.id); if (it) { outline(c, it, blue, 2.5, 3); if (ui.over.p) { const s = toScreen(ui.over.p.x, ui.over.p.y); c.fillStyle = blue; c.beginPath(); c.arc(s.x, s.y, 6, 0, 7); c.fill(); } } }
  const list = selected();
  if (list.length && !ui.frame) {
    for (const it of list) if (!it.hid) outline(c, it, blue, list.length > 1 ? 1 : 1.5);
    const b = selBox();
    if (b && !ui.edit) {
      if (!b.one) { const p = toScreen(b.x, b.y); c.strokeStyle = blue; c.lineWidth = 1.5; c.setLineDash(list.some(i => i.locked) ? [5, 4] : []); c.strokeRect(p.x, p.y, b.w * cam.z, b.h * cam.z); c.setLineDash([]); }
      if (!ui.drag || ui.drag === "line") for (const k of handles(b)) {
        c.fillStyle = "#fff"; c.strokeStyle = blue; c.lineWidth = 1.5; c.beginPath();
        if (k.k === "rot") { c.arc(k.x, k.y, 7, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.arc(k.x, k.y, 3, .6, 5.4); c.stroke(); continue; }
        if (k.dot) c.arc(k.x, k.y, 6, 0, 7);
        else if (k.edge) { const v = k.u !== .5 === (Math.abs(Math.sin((b.r || 0) * Math.PI / 180)) < .7); c.roundRect(k.x - (v ? 3 : 8), k.y - (v ? 8 : 3), v ? 6 : 16, v ? 16 : 6, 3); }
        else c.arc(k.x, k.y, 5, 0, 7);
        c.fill(); c.stroke();
      }
    }
    for (const d of connectDots()) {
      const on = ui.dots === d.side;
      c.fillStyle = on ? blue : "rgba(0,122,255,.38)"; c.beginPath(); c.arc(d.x, d.y, on ? 9 : 5, 0, 7); c.fill();
      if (on) { c.strokeStyle = "#fff"; c.lineWidth = 2; c.lineCap = "round"; const a = Math.atan2(d.d.y, d.d.x), s = Math.sin(a), k = Math.cos(a), q = (x, y) => [d.x + x * k - y * s, d.y + x * s + y * k]; c.beginPath(); c.moveTo(...q(-4, 0)); c.lineTo(...q(4, 0)); c.moveTo(...q(1, -3)); c.lineTo(...q(4, 0)); c.lineTo(...q(1, 3)); c.stroke(); }
    }
  } else if (ui.hover && ui.tool === "select" && !ui.frame) { const it = store.get(ui.hover); if (it) outline(c, it, "rgba(0,122,255,.55)", 1.5); }
  c.strokeStyle = "#FF2D78"; c.lineWidth = 1;
  for (const g of ui.guides) { const a = toScreen(g.x1, g.y1), b = toScreen(g.x2, g.y2); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
  if (ui.box) { const a = toScreen(ui.box.x, ui.box.y); c.fillStyle = "rgba(0,122,255,.10)"; c.strokeStyle = blue; c.lineWidth = 1; c.beginPath(); c.rect(a.x, a.y, ui.box.w * cam.z, ui.box.h * cam.z); c.fill(); c.stroke(); }
  if (ui.ghost) {  // 描いている途中の部品
    c.save(); c.setTransform(cam.z * dpr, 0, 0, cam.z * dpr, -cam.x * cam.z * dpr, -cam.y * cam.z * dpr);
    if (ui.ghost.faint) c.globalAlpha = .5;
    drawItem(c, ui.ghost.op != null || !ui.ghost.faint ? ui.ghost : { ...ui.ghost, op: .55 }, { zoom: cam.z, get: store.get }); c.restore();
  }
  const now = performance.now();
  for (const [k, l] of ui.lasers) {
    l.pts = l.pts.filter(p => now - p.t < 900);
    if (!l.pts.length) { ui.lasers.delete(k); continue; }
    c.lineCap = "round"; c.strokeStyle = l.color;
    for (let i = 1; i < l.pts.length; i++) { const a = toScreen(l.pts[i - 1].x, l.pts[i - 1].y), b = toScreen(l.pts[i].x, l.pts[i].y), k2 = 1 - (now - l.pts[i].t) / 900; c.globalAlpha = k2; c.lineWidth = 2 + 5 * k2; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    c.globalAlpha = 1;
    setTimeout(() => dirty(2), 16);
  }
}
function frame() {
  const n = need; need = 0;
  if (!store) return;
  if (n & 1) paintMain();
  paintOver();
  for (const f of hooks) f(n);
}
