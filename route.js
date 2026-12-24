// 線の両端がどこに付くかと、線の通り道。
import { shapePath } from "./shapes.js";

const probe = document.createElement("canvas").getContext("2d");
const SIDE = { t: [.5, 0, 0, -1], r: [1, .5, 1, 0], b: [.5, 1, 0, 1], l: [0, .5, -1, 0] };
export const spin = (x, y, cx, cy, deg) => {
  if (!deg) return { x, y };
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { x: cx + (x - cx) * c - (y - cy) * s, y: cy + (x - cx) * s + (y - cy) * c };
};
export const mid = i => ({ x: i.x + i.w / 2, y: i.y + i.h / 2 });
/** 回した部品を囲む、まっすぐな箱。 */
export function around(i) {
  if (!i.r) return { x: i.x, y: i.y, w: i.w, h: i.h };
  const a = i.r * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), w = i.w * c + i.h * s, h = i.w * s + i.h * c, m = mid(i);
  return { x: m.x - w / 2, y: m.y - h / 2, w, h };
}
export const union = list => {
  if (!list.length) return null;
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const r of list) { a = Math.min(a, r.x); b = Math.min(b, r.y); c = Math.max(c, r.x + r.w); d = Math.max(d, r.y + r.h); }
  return { x: a, y: b, w: c - a, h: d - b };
};
/** 真ん中から (dx,dy) の向きに進んで、形の縁に当たる所（部品の中での割合）。 */
function edge(it, dx, dy) {
  const kind = it.type === "shape" ? it.kind : "rect", hw = it.w / 2, hh = it.h / 2;
  const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  let k = 1;
  if (!["rect", "round", "sub", "bracket"].includes(kind)) {
    const { path } = shapePath(kind, it.w, it.h);
    if (probe.isPointInPath(path, hw, hh)) {
      let a = 0, b = 1;
      for (let i = 0; i < 12; i++) { const m = (a + b) / 2; probe.isPointInPath(path, hw + dx * t * m, hh + dy * t * m) ? a = m : b = m; }
      k = b;
    }
  }
  return { u: (hw + dx * t * k) / it.w, v: (hh + dy * t * k) / it.h };
}
const place = (it, u, v) => { const m = mid(it); return spin(it.x + u * it.w, it.y + v * it.h, m.x, m.y, it.r); };
function heading(it, dx, dy) {  // 回した向きを、上下左右のどれかに寄せる
  const p = spin(dx, dy, 0, 0, it.r);
  return Math.abs(p.x) > Math.abs(p.y) ? { x: Math.sign(p.x), y: 0 } : { x: 0, y: Math.sign(p.y) };
}
export function sidePoint(it, s) {
  const [, , dx, dy] = SIDE[s], e = edge(it, dx, dy);
  return { ...place(it, e.u, e.v), d: heading(it, dx, dy), side: s };
}
export const sides = it => (it.type === "mind" ? ["l", "r"] : ["t", "r", "b", "l"]).map(s => sidePoint(it, s));

function pinned(it, end) {
  const d = [["t", end.v], ["b", 1 - end.v], ["l", end.u], ["r", 1 - end.u]].sort((a, b) => a[1] - b[1])[0][0];
  if (end.side) return sidePoint(it, end.side);
  const [, , dx, dy] = SIDE[d];
  return { ...place(it, end.u, end.v), d: heading(it, dx, dy) };
}
function ends(ln, A, B) {
  // 付いていた相手がいないときは、最後の場所。それも分からなければ、もう片方の近くに出す
  const free = (e, o, s) => e?.x != null ? { x: e.x, y: e.y || 0, d: null } : o ? { x: o.x + o.w / 2 + s * (o.w / 2 + 80), y: o.y + o.h / 2, d: null } : { x: 0, y: 0, d: null };
  let a = A ? (ln.a.u != null || ln.a.side ? pinned(A, ln.a) : null) : free(ln.a, B, -1);
  let b = B ? (ln.b.u != null || ln.b.side ? pinned(B, ln.b) : null) : free(ln.b, A, 1);
  if (a && b) return [a, b];
  if (ln.route === "straight") {  // 向かい合う所を、真ん中どうしの線で決める
    const ca = a || mid(A), cb = b || mid(B);
    const aim = (it, from, to) => { const v = spin(to.x - from.x, to.y - from.y, 0, 0, -(it.r || 0)); if (!v.x && !v.y) v.y = 1; const e = edge(it, v.x, v.y); return { ...place(it, e.u, e.v), d: null }; };
    return [a || aim(A, ca, cb), b || aim(B, cb, ca)];
  }
  const as = a ? [a] : sides(A), bs = b ? [b] : sides(B);
  let best = null;
  for (const p of as) for (const q of bs) {
    const dx = q.x - p.x, dy = q.y - p.y;
    let c = Math.abs(dx) + Math.abs(dy);
    if (p.d && p.d.x * dx + p.d.y * dy <= 0) c += 220;
    if (q.d && q.d.x * dx + q.d.y * dy >= 0) c += 220;
    if (p.d && q.d && p.d.x === -q.d.x && p.d.y === -q.d.y) c -= 40;
    if (!best || c < best.c) best = { c, p, q };
  }
  return [best.p, best.q];
}

/** 直角に曲がる道。2つの箱をよけて、短くて曲がりの少ないものを探す。 */
function elbow(p, q, A, B) {
  const ra = A && around(A), rb = B && around(B);
  let m = 24;
  if (ra && rb) {
    const gx = Math.max(rb.x - ra.x - ra.w, ra.x - rb.x - rb.w), gy = Math.max(rb.y - ra.y - ra.h, ra.y - rb.y - rb.h), g = Math.max(gx, gy);
    if (g > 0) m = Math.min(m, g / 2);
  }
  const step = (s, k) => s.d ? { x: s.x + s.d.x * k, y: s.y + s.d.y * k } : { x: s.x, y: s.y };
  const s = step(p, m), t = step(q, m), xs = new Set([s.x, t.x, (s.x + t.x) / 2]), ys = new Set([s.y, t.y, (s.y + t.y) / 2]);
  for (const r of [ra, rb]) if (r) { xs.add(r.x - m).add(r.x + r.w + m); ys.add(r.y - m).add(r.y + r.h + m); }
  // 同じ長さなら、2つの間の真ん中で曲がる
  const apart = (a, b, c, d, or) => a + b < c ? (a + b + c) / 2 : c + d < a ? (c + d + a) / 2 : or;
  const mx = ra && rb ? apart(ra.x, ra.w, rb.x, rb.w, (s.x + t.x) / 2) : (s.x + t.x) / 2, my = ra && rb ? apart(ra.y, ra.h, rb.y, rb.h, (s.y + t.y) / 2) : (s.y + t.y) / 2;
  xs.add(mx); ys.add(my);
  const X = [...xs].sort((a, b) => a - b), Y = [...ys].sort((a, b) => a - b), nx = X.length, ny = Y.length;
  const e = .5, hits = (x1, y1, x2, y2) => [ra, rb].some(r => r && Math.max(x1, x2) > r.x + e && Math.min(x1, x2) < r.x + r.w - e && Math.max(y1, y2) > r.y + e && Math.min(y1, y2) < r.y + r.h - e);
  const D = [[1, 0], [0, 1], [-1, 0], [0, -1]], dir = d => D.findIndex(v => v[0] === d.x && v[1] === d.y);
  const N = nx * ny * 4, cost = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const id = (i, j, d) => (j * nx + i) * 4 + d, si = X.indexOf(s.x), sj = Y.indexOf(s.y), ti = X.indexOf(t.x), tj = Y.indexOf(t.y);
  const open = [];
  for (let d = 0; d < 4; d++) if (!p.d || dir(p.d) === d) { cost[id(si, sj, d)] = 0; open.push(id(si, sj, d)); }
  const last = q.d ? dir({ x: -q.d.x || 0, y: -q.d.y || 0 }) : -1;
  let end = -1, best = Infinity;
  while (open.length) {
    let k = 0;
    for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[k]]) k = i;
    const n = open.splice(k, 1)[0];
    if (done[n]) continue;
    done[n] = 1;
    if (cost[n] >= best) break;
    const d = n % 4, c = n >> 2, i = c % nx, j = (c - i) / nx;
    if (i === ti && j === tj) {
      const turn = last < 0 || last === d ? 0 : (last + 2) % 4 === d ? 1e4 : 40;
      if (cost[n] + turn < best) { best = cost[n] + turn; end = n; }
      continue;
    }
    for (let f = 0; f < 4; f++) {
      if ((f + 2) % 4 === d) continue;
      const a = i + D[f][0], b = j + D[f][1];
      if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
      const len = Math.abs(X[a] - X[i]) + Math.abs(Y[b] - Y[j]);
      const v = cost[n] + len + (f === d ? 0 : (f % 2 ? X[i] === mx : Y[j] === my) ? 40 : 41) + (hits(X[i], Y[j], X[a], Y[b]) ? 2000 : 0), g = id(a, b, f);
      if (v < cost[g]) { cost[g] = v; from[g] = n; open.push(g); }
    }
  }
  const mids = [];
  for (let n = end; n >= 0; n = from[n]) { const c = n >> 2, i = c % nx; mids.unshift({ x: X[i], y: Y[(c - i) / nx] }); }
  const pts = [{ x: p.x, y: p.y }, ...mids, { x: q.x, y: q.y }], out = [];
  for (const v of pts) {
    const a = out.at(-1), b = out.at(-2);
    if (a && Math.abs(a.x - v.x) < .01 && Math.abs(a.y - v.y) < .01) continue;
    if (a && b && (Math.abs(a.x - b.x) < .01 && Math.abs(a.x - v.x) < .01 || Math.abs(a.y - b.y) < .01 && Math.abs(a.y - v.y) < .01)) out.pop();
    out.push(v);
  }
  return out.length > 1 ? out : [pts[0], pts.at(-1)];
}

const geos = new WeakMap();
/** 線の形。pts は当たり判定にも使う折れ線、curve があれば曲線で描く。 */
export function lineGeo(ln, get) {
  const A = ln.a?.id ? get(ln.a.id) : null, B = ln.b?.id ? get(ln.b.id) : null;
  let g = geos.get(ln);
  if (g && g.A === A && g.B === B) return g;
  const [p, q] = ends(ln, A, B);
  let pts, curve = null;
  if (ln.route === "straight") pts = [p, q];
  else if (ln.route === "curve") {
    const dist = Math.hypot(q.x - p.x, q.y - p.y), k = Math.min(Math.max(30, dist * .42), 260);
    const lean = (s, o) => s.d || (Math.abs(o.x - s.x) > Math.abs(o.y - s.y) ? { x: Math.sign(o.x - s.x), y: 0 } : { x: 0, y: Math.sign(o.y - s.y) });
    const d1 = lean(p, q), d2 = lean(q, p);
    curve = [p, { x: p.x + d1.x * k, y: p.y + d1.y * k }, { x: q.x + d2.x * k, y: q.y + d2.y * k }, q];
    pts = Array.from({ length: 29 }, (_, i) => {
      const t = i / 28, u = 1 - t, [a, b, c, d] = curve;
      return { x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y };
    });
  } else pts = elbow(p, q, A, B);
  let len = 0;
  const seg = pts.slice(1).map((b, i) => Math.hypot(b.x - pts[i].x, b.y - pts[i].y));
  for (const s of seg) len += s;
  let half = len / 2, i = 0;
  while (i < seg.length - 1 && half > seg[i]) half -= seg[i++];
  const r = seg[i] ? half / seg[i] : 0, m = { x: pts[i].x + (pts[i + 1].x - pts[i].x) * r, y: pts[i].y + (pts[i + 1].y - pts[i].y) * r };
  const xs = pts.map(v => v.x), ys = pts.map(v => v.y), x = Math.min(...xs), y = Math.min(...ys);
  g = { A, B, p, q, pts, curve, mid: m, len, box: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } };
  geos.set(ln, g);
  return g;
}
export function nearLine(pts, x, y) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
    const t = l ? Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / l)) : 0;
    best = Math.min(best, Math.hypot(x - a.x - dx * t, y - a.y - dy * t));
  }
  return best;
}
