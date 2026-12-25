// マウス・ペン・指・キーボード。押してから離すまでの動きを1つずつ「手つき」として持つ。
import { $, clamp, closePop, h, toast, uid } from "./util.js";
import * as A from "./actions.js";
import * as edit from "./edit.js";
import { EDITABLE, sized, tableGeo } from "./boxes.js";
import { reactions, VOTABLE } from "./draw.js";
import { lineGeo, mid, sides, spin } from "./route.js";
import { rootOf } from "./mind.js";
import { loosen } from "./store.js";
import { box, cam, CONNECT, connectDots, cross, dirty, fitAll, goto, halt, handleAt, handles, hitAt, frameAt, hits, holds, local, look, selBox, selected, store, toScreen, toWorld, ui, union, viewBox, markAt, zoomAt } from "./view.js";

const cv = $("#over");
export const on = { menu() {}, thread() {}, card() {}, tool() {}, emit() {}, present() {}, side() {}, help() {}, newComment() {}, free() {}, why() {}, refs() {}, shut() {} };
let g = null, space = false, panned = false, lastEvt = null;
const MIN = 8;

export function setTool(t, opt = {}) {
  edit.end();
  ui.tool = t; ui.toolOpt = opt; ui.ghost = null; ui.hover = null;
  document.body.dataset.tool = t;
  if (t !== "select" && t !== "hand") { ui.sel.clear(); A.picked(); }
  dirty(2); on.tool(t);
}
const at = e => toWorld(e.clientX, e.clientY);

// ---- 手つき ----
const pan = (e, click) => {
  const s = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y };
  let moved = false;
  document.body.classList.add("panning");
  return {
    move(e) {
      if (!moved) { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 4) return; halt(); if (cam.x !== s.cx || cam.y !== s.cy) Object.assign(s, { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y }); }
      moved = panned = true; on.free(); look(s.cx - (e.clientX - s.x) / cam.z, s.cy - (e.clientY - s.y) / cam.z, cam.z);
    },
    up(e) { document.body.classList.remove("panning"); if (!moved) click?.(e); }, cancel() { document.body.classList.remove("panning"); },
  };
};
const snapTo = (movers) => {  // そろえる相手の、左・中・右と上・中・下
  const v = viewBox(), xs = [], ys = [];
  for (const it of store.sorted) {
    if (movers.has(it.id) || ["line", "pen", "comment"].includes(it.type) || it.type === "mind" && it.up) continue;
    const b = box(it);
    if (!cross(b, v)) continue;
    for (const p of [b.x, b.x + b.w / 2, b.x + b.w]) xs.push([p, b]);
    for (const p of [b.y, b.y + b.h / 2, b.y + b.h]) ys.push([p, b]);
    if (xs.length > 1500) break;
  }
  const near = (list, mine) => { let best = null, d = 6 / cam.z; for (const m of mine) for (const [p, b] of list) { const k = Math.abs(p - m); if (k < d - 1e-6) { d = k; best = { by: p - m, p, b }; } } return best; };
  return (b, ax = [0, .5, 1], ay = [0, .5, 1]) => {
    const sx = near(xs, ax.map(k => b.x + b.w * k)), sy = near(ys, ay.map(k => b.y + b.h * k)), n = { ...b, x: b.x + (sx?.by || 0), y: b.y + (sy?.by || 0) };
    ui.guides = [];
    if (sx) ui.guides.push({ x1: sx.p, x2: sx.p, y1: Math.min(n.y, sx.b.y), y2: Math.max(n.y + n.h, sx.b.y + sx.b.h) });
    if (sy) ui.guides.push({ y1: sy.p, y2: sy.p, x1: Math.min(n.x, sy.b.x), x2: Math.max(n.x + n.w, sy.b.x + sy.b.w) });
    return { dx: sx?.by || 0, dy: sy?.by || 0 };
  };
};
function moveItems(e, click) {
  const p0 = at(e);
  let started = false, start, b0, snap, ids;
  const begin = e => {
    started = true; store.begin();
    if (e.altKey) A.duplicate(0, 0);
    ids = new Set(A.withContents([...ui.sel]));
    start = [...ids].map(store.get).filter(i => i && !i.locked && !(i.type === "mind" && i.up));
    const solid = start.filter(i => i.type !== "line" && i.type !== "comment");
    b0 = union((solid.length ? solid : start).map(box)); snap = snapTo(ids); ui.drag = "move"; dirty(2);
  };
  return {
    move(e) {
      if (!started) { if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 4) return; begin(e); }
      const p = at(e);
      let dx = p.x - p0.x, dy = p.y - p0.y;
      if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? dy = 0 : dx = 0;
      ui.guides = [];
      if (!(e.ctrlKey || e.metaKey) && b0) { const s = snap({ ...b0, x: b0.x + dx, y: b0.y + dy }); if (!e.shiftKey || dx) dx += s.dx; if (!e.shiftKey || dy) dy += s.dy; }
      store.change(start.flatMap(i => {
        if (i.type !== "line") return [[i.id, { x: i.x + dx, y: i.y + dy, ...(i.type === "comment" ? { on: null } : {}) }]];
        const n = {}; for (const k of ["a", "b"]) if (!i[k]?.id) n[k] = { ...i[k], x: i[k].x + dx, y: i[k].y + dy };
        return Object.keys(n).length ? [[i.id, n]] : [];
      }));
    },
    up(e) { ui.guides = []; ui.drag = null; if (started) store.commit(); else click?.(e); dirty(); edit.arm(); },
    cancel() { ui.guides = []; ui.drag = null; if (started) { store.abort(); } },
  };
}
/** 枝をつかんで、別の枝の下へ移す。 */
function moveBranch(e, it, click) {
  let started = false;
  const kids = new Set([it.id, ...A.withContents([it.id])]);
  const p0 = at(e);
  return {
    move(e) {
      if (!started && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 5) return;
      started = true; ui.drag = "move";
      const p = at(e), to = hitAt(p, i => i.type === "mind" && !kids.has(i.id));
      ui.ghost = { ...it, up: null, x: it.x + p.x - p0.x, y: it.y + p.y - p0.y, faint: 1 };
      ui.over = to ? { id: to.id } : null; dirty(2);
    },
    up(e) {
      const to = ui.over && store.get(ui.over.id), p = at(e); ui.ghost = ui.over = ui.drag = null; dirty(2);
      if (!started) return click?.(e);
      const up = to || store.get(it.up), root = rootOf(store.items, it), side = p.x < root.x + root.w / 2 ? -1 : 1;
      const same = !to && it.up === root.id;  // 相手がなければ、同じ親の中で順番と左右を変える
      const kin = [...store.items.values()].filter(i => i.type === "mind" && i.up === up.id && i.id !== it.id && (!same || (i.side || 1) === side)).sort((a, b) => a.y - b.y);
      const next = to ? -1 : kin.findIndex(k => k.y + k.h / 2 > p.y), i = next < 0 ? kin.length : next;
      const a = kin[i - 1]?.ord ?? (kin[i]?.ord ?? 1) - 2, b = kin[i]?.ord ?? a + 2;
      store.change([[it.id, { up: up.id, ord: (a + b) / 2, side: up.up ? null : side }]]);
    },
    cancel() { ui.ghost = ui.over = ui.drag = null; dirty(2); },
  };
}
function marquee(e, click) {
  const p0 = at(e), base = e.shiftKey ? new Set(ui.sel) : new Set();
  let on = false;
  return {
    move(e) {
      if (!on && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 4) return;
      on = true;
      const p = at(e), b = ui.box = { x: Math.min(p0.x, p.x), y: Math.min(p0.y, p.y), w: Math.abs(p.x - p0.x), h: Math.abs(p.y - p0.y) };
      ui.drag = "box"; ui.sel = new Set(base);
      for (const i of store.sorted) if (!i.locked && i.type !== "comment" && (i.type === "frame" ? holds(b, i) : i.type === "line" ? lineGeo(i, store.get).pts.some(q => cross({ ...q, w: 0, h: 0 }, b)) : cross(box(i), b))) for (const m of A.mates(i)) ui.sel.add(m);
      dirty(2);
    },
    up(e) { ui.box = ui.drag = null; dirty(2); on ? A.picked() : click?.(e); }, cancel() { ui.box = ui.drag = null; dirty(2); },
  };
}

const LOCKED = new Set(["image", "emoji"]);  // 縦横の比を守る部品
function resize(e, k) {
  const list = selected(), b = selBox(), p0 = at(e), one = b.one, r = b.r || 0;
  const au = k.edge && k.u === .5 ? .5 : 1 - k.u, av = k.edge && k.v === .5 ? .5 : 1 - k.v, c0 = { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  const world = (u, v) => spin(b.x + u * b.w, b.y + v * b.h, c0.x, c0.y, r), A0 = world(au, av), H0 = world(k.u, k.v), off = { x: H0.x - p0.x, y: H0.y - p0.y };
  const start = list.filter(i => !(i.type === "mind" && i.up)), snap = snapTo(new Set(list.map(i => i.id)));
  store.begin(); ui.drag = "size";
  return {
    move(e) {
      const p = at(e);
      let q = { x: p.x + off.x, y: p.y + off.y };
      const text = one?.type === "text", keep = !one || !k.edge && (LOCKED.has(one.type) || text || one.type === "sticky" || e.shiftKey) || k.edge && LOCKED.has(one.type);
      ui.guides = [];
      if (!r && !keep && !(e.ctrlKey || e.metaKey)) { const s = snap({ x: q.x, y: q.y, w: 0, h: 0 }, k.u === .5 ? [] : [0], k.v === .5 ? [] : [0]); q = { x: q.x + s.dx, y: q.y + s.dy }; }
      const d = spin(q.x - A0.x, q.y - A0.y, 0, 0, -r);
      let w = k.u === .5 ? b.w : Math.max(MIN, d.x * (k.u ? 1 : -1)), h = k.v === .5 ? b.h : Math.max(MIN, d.y * (k.v ? 1 : -1));
      if (keep) { const s = Math.max(MIN / b.w, MIN / b.h, k.edge ? (k.u === .5 ? h / b.h : w / b.w) : Math.max(w / b.w, h / b.h)); w = b.w * s; h = b.h * s; }
      if (one) {
        const kx = w / b.w, m = spin(k.u === .5 ? 0 : (k.u - .5) * w, k.v === .5 ? 0 : (k.v - .5) * h, 0, 0, r), c = { x: A0.x + m.x, y: A0.y + m.y };
        let n = { w, h };
        if (one.type === "text") n = k.edge ? { w: Math.max(w, one.fs || 20), auto: 0 } : { w, h, fs: Math.max(4, (one.fs || 20) * kx) };
        else if (one.type === "table") n = { cols: one.cols.map(q => ({ ...q, w: Math.max(30, q.w * kx) })) };
        else if (one.type === "sticky" && one.fs && !k.edge) n.fs = one.fs * kx;
        else if (one.type === "card") n = { w: Math.max(160, w) };
        const next = { ...one, ...n }; Object.assign(n, sized(next)); Object.assign(next, n);
        n.x = c.x - next.w / 2; n.y = c.y - next.h / 2;
        if (k.edge && k.v === .5 && next.h !== b.h && !r) n.y = one.y;  // 幅だけ変えたときは、上をそろえたまま伸びる
        store.change([[one.id, n]]);
      } else {
        const s = w / b.w;
        store.change(start.map(i => {
          const mv = (x, y) => ({ x: A0.x + (x - A0.x) * s, y: A0.y + (y - A0.y) * s });
          if (i.type === "line") { const n = {}; for (const q of ["a", "b"]) if (!i[q]?.id) n[q] = { ...i[q], ...mv(i[q].x, i[q].y) }; return [i.id, n]; }
          const n = mv(i.x, i.y);
          if (i.type === "mind") return [i.id, n];
          Object.assign(n, { w: i.w * s, h: i.h * s });
          if (i.fs) n.fs = i.fs * s;
          if (i.type === "table") { n.cols = i.cols.map(q => ({ ...q, w: q.w * s })); n.rows = i.rows.map(q => ({ ...q, h: q.h * s })); if (!i.fs) n.fs = 14 * s; }
          return [i.id, { ...n, ...(i.type === "text" ? {} : sized({ ...i, ...n })) }];
        }));
      }
    },
    up() { ui.guides = []; ui.drag = null; store.commit(); dirty(); edit.arm(); }, cancel() { ui.guides = []; ui.drag = null; store.abort(); },
  };
}
function rotate() {
  const it = selBox().one, c = mid(it), h0 = handles().find(k => k.k === "rot"), s0 = toWorld(h0.x, h0.y), base = Math.atan2(s0.y - c.y, s0.x - c.x), r0 = it.r || 0;
  store.begin(); ui.drag = "size";
  return {
    move(e) {
      const p = at(e);
      let r = r0 + (Math.atan2(p.y - c.y, p.x - c.x) - base) * 180 / Math.PI;
      r = ((r + 180) % 360 + 360) % 360 - 180;
      if (e.shiftKey) r = Math.round(r / 15) * 15; else { const n = Math.round(r / 45) * 45; if (Math.abs(r - n) < 3) r = n; }
      store.change([[it.id, { r: Math.round(r * 10) / 10 || null }]]);
    },
    up() { ui.drag = null; store.commit(); dirty(); edit.arm(); }, cancel() { ui.drag = null; store.abort(); },
  };
}

// ---- 線 ----
const HOOKABLE = new Set([...CONNECT, "mind", "frame"]);
/** その場所にある部品への付き方。辺の真ん中に近ければそこに、中なら自動で付く。 */
function attach(p, skip) {
  const tol = 14 / cam.z, s = store.sorted;
  for (let i = s.length - 1; i >= 0; i--) {
    const it = s[i];
    if (!HOOKABLE.has(it.type) || it.id === skip) continue;
    const q = local(it, p);
    if (q.x < -tol || q.y < -tol || q.x > it.w + tol || q.y > it.h + tol) continue;
    const near = sides(it).map(v => [Math.hypot(v.x - p.x, v.y - p.y), v]).sort((a, b) => a[0] - b[0])[0];
    if (near[0] < Math.min(18 / cam.z, Math.min(it.w, it.h) * .3)) return { end: { id: it.id, side: near[1].side, x: near[1].x, y: near[1].y }, p: near[1] };
    if (it.type === "frame") continue;
    return { end: { id: it.id, x: p.x, y: p.y } };
  }
  return null;
}
const lineLook = () => A.recall("line", { route: "elbow", color: "#1D1D1F", sw: 2, sb: "arrow" });
function pullLine(e, id, key, { fresh, from, side } = {}) {  // 線の片方の端を持って動かす
  let far = false;
  ui.drag = "line";
  return {
    move(e) {
      const p = at(e), it = store.get(id), other = it?.[key === "a" ? "b" : "a"];
      if (!it) return;
      if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 6) far = true;
      const h = e.ctrlKey || e.metaKey ? null : attach(p, other?.id);
      ui.over = h && { id: h.end.id, p: h.p };
      let q = p;
      if (!h && e.shiftKey) { const o = lineGeo(it, store.get)[key === "a" ? "q" : "p"], a = Math.round(Math.atan2(p.y - o.y, p.x - o.x) / (Math.PI / 4)) * Math.PI / 4, l = Math.hypot(p.x - o.x, p.y - o.y); q = { x: o.x + Math.cos(a) * l, y: o.y + Math.sin(a) * l }; }
      store.change([[id, { [key]: h ? h.end : { x: q.x, y: q.y } }]]);
    },
    up(e) {
      const landed = ui.over; ui.over = ui.drag = null; dirty();
      if (fresh && !far) { store.change([[id, null]]); store.commit(); ui.sel.clear(); if (from) A.neighbor(from, side); else A.picked(); if (!from) setTool("select"); return; }
      if (fresh && from && !landed) { store.abort(); const n = A.neighbor(from, side, at(e)); if (EDITABLE.has(store.get(n)?.type)) edit.begin(n); return; }
      store.commit();
      A.select(id);
      if (fresh && ui.tool !== "select") setTool("select"), A.select(id);
    },
    cancel() { ui.over = ui.drag = null; store.abort(); },
  };
}
function newLine(e, a, opt) {
  const p = at(e), id = uid();
  store.begin();
  store.change([[id, { $new: 1, type: "line", ...lineLook(), ...ui.toolOpt, a, b: { x: p.x, y: p.y }, z: store.top(), by: A.me.name }]]);
  ui.sel = new Set(opt?.from ? [] : [id]);
  return pullLine(e, id, "b", { fresh: true, ...opt });
}

// ---- 描く ----
function pen(e) {
  const hl = ui.tool === "marker", look = A.recall(hl ? "marker" : "pen", hl ? { color: "#FFCC00", sw: 18 } : { color: "#1D1D1F", sw: 3 }), pts = [at(e)];
  const make = list => {
    const b = union(list.map(p => ({ ...p, w: 0, h: 0 }))), w = Math.max(b.w, .5), h = Math.max(b.h, .5);
    return { type: "pen", x: b.x, y: b.y, w, h, ow: w, oh: h, pts: list.flatMap(p => [Math.round((p.x - b.x) * 10) / 10, Math.round((p.y - b.y) * 10) / 10]), color: look.color, sw: look.sw / (ui.toolOpt.zoomed ? cam.z : 1), ...(hl ? { hl: 1 } : {}) };
  };
  ui.drag = "draw";
  return {
    move(e) {
      if (e.shiftKey) { pts.length = 1; pts.push(at(e)); }
      else for (const c of e.getCoalescedEvents?.() || [e]) { const p = at(c), q = pts.at(-1); if (Math.hypot(p.x - q.x, p.y - q.y) * cam.z > 1.5) pts.push(p); }
      ui.ghost = make(pts); dirty(2);
    },
    up() { ui.ghost = ui.drag = null; const s = thin(pts, .7 / cam.z); A.add({ ...make(s), z: store.top() }, { sel: false }); dirty(); },
    cancel() { ui.ghost = ui.drag = null; dirty(2); },
  };
}
function thin(pts, tol) {  // 形を変えない点を省く
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), p = pts[a], q = pts[b], dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1e-9;
    let far = 0, n = -1;
    for (let i = a + 1; i < b; i++) { const v = pts[i], t = clamp(((v.x - p.x) * dx + (v.y - p.y) * dy) / l / l, 0, 1), d = Math.hypot(v.x - p.x - dx * t, v.y - p.y - dy * t); if (d > far) { far = d; n = i; } }
    if (far > tol) { keep[n] = 1; stack.push([a, n], [n, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
function erase(e) {
  let q = at(e);
  const wipe = p => {
    const n = Math.max(1, Math.ceil(Math.hypot(p.x - q.x, p.y - q.y) * cam.z / 5)), gone = [];
    for (let i = 0; i <= n; i++) { const v = { x: q.x + (p.x - q.x) * i / n, y: q.y + (p.y - q.y) * i / n }; for (const it of store.sorted) if (it.type === "pen" && !it.locked && !gone.includes(it.id) && hits(it, v, 8 / cam.z)) gone.push(it.id); }
    q = p;
    if (gone.length) store.change([...loosen(new Set(gone), store.items), ...gone.map(id => [id, null])]);
  };
  store.begin(); wipe(q);
  return { move(e) { wipe(at(e)); }, up() { store.commit(); }, cancel() { store.commit(); } };
}
function laser() {
  const send = e => { const p = at(e); on.emit("laser", { x: p.x, y: p.y }); beam("me", p, A.me.color); };
  return { move: send, up() {}, cancel() {} };
}
export function beam(key, p, color) { const l = ui.lasers.get(key) || { pts: [], color }; l.color = color; l.pts.push({ x: p.x, y: p.y, t: performance.now() }); ui.lasers.set(key, l); dirty(2); }

// ---- 置く ----
const DEF = {
  sticky: () => ({ w: 200, h: 200, ...A.recall("sticky", { color: "#FFE680" }) }),
  shape: () => ({ w: 160, h: 110, ...A.recall("shape", { kind: "round", fill: "#FFFFFF", stroke: "#1D1D1F", sw: 2 }) }),
  text: () => ({ w: 12, h: 28, fs: 24, auto: 1, ...A.recall("text", {}) }),
  frame: () => ({ w: 800, h: 450, title: `枠 ${store.sorted.filter(i => i.type === "frame").length + 1}` }),
  card: () => ({ w: 280, h: 90, st: "todo", color: "#007AFF" }),
  emoji: () => ({ w: 72, h: 72, ch: "👍" }),
};
export const defaults = t => ({ type: t, ...DEF[t]() });
function putNew(e) {
  const t = ui.tool, p0 = at(e), d = { ...defaults(t), ...ui.toolOpt }, id = uid(), z = store.top();
  let on = false;
  store.begin(); ui.ghost = null; ui.drag = "new";
  return {
    move(e) {
      if (!on && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 6 || t === "card") return;
      const p = at(e);
      let w = p.x - p0.x, h = p.y - p0.y;
      if (e.shiftKey || t === "sticky" || t === "emoji") { const s = Math.max(Math.abs(w), Math.abs(h)); w = Math.sign(w || 1) * s; h = Math.sign(h || 1) * s; }
      const b = { x: Math.min(p0.x, p0.x + w), y: t === "text" ? p0.y - 14 : Math.min(p0.y, p0.y + h), w: Math.max(Math.abs(w), MIN), h: Math.max(Math.abs(h), MIN) };
      const n = t === "text" ? { x: b.x, y: b.y, w: Math.max(b.w, 40), h: 34, auto: 0 } : b;
      store.change([[id, on ? n : { $new: 1, ...d, z, by: A.me.name, ...n }]]); on = true;
    },
    up() {
      ui.drag = null;
      if (!on) store.change([[id, { $new: 1, ...d, z, by: A.me.name, x: p0.x - (t === "text" ? 0 : d.w / 2), y: p0.y - d.h / 2 }]]);
      store.commit();
      setTool("select"); A.select(id);
      if (["sticky", "text", "card", "shape"].includes(t)) edit.begin(id); else if (t === "frame") edit.begin(id, { all: true });
    },
    cancel() { ui.drag = null; store.abort(); },
  };
}

// ---- 選ぶ ----
function down(e) {
  const p = at(e), S = { x: e.clientX, y: e.clientY }, finger = e.pointerType === "touch";
  const mark = e.button === 0 && !space && markFor(e, p);
  if (mark) { const { k, it } = mark, shut = on.shut(e); return pan(e, () => { if (shut !== k + it.id) on[k](it.id); }); }
  if (e.button === 1 || e.button === 0 && space || ui.tool === "hand" || ui.frame && ui.tool !== "laser" && ui.tool !== "pen") return pan(e, () => ui.frame && on.present("next"));
  if (e.button === 2) return pan(e);
  if (e.button !== 0 && e.button !== 5) return null;
  if (ui.tool === "laser") return laser();
  if (store.readonly) { const c = hitAt(p, i => i.type === "comment"); return pan(e, () => { const l = hitAt(p); if (c) on.thread(c.id); else if (l?.link && badge(l, p)) openLink(l.link); }); }
  if (e.button === 5 || ui.tool === "eraser") return erase(e);
  switch (ui.tool) {
    case "pen": case "marker": return pen(e);
    case "line": { const h = attach(p); return newLine(e, h ? h.end : { x: p.x, y: p.y }); }
    case "mind": return { move() {}, up() { setTool("select"); A.newMind(p); }, cancel() {} };
    case "comment": return { move() {}, up(e) { const q = at(e), it = hitAt(q, i => !["line", "comment", "frame"].includes(i.type)); setTool("select"); on.newComment(q, it && { on: it.id, ...(l => ({ u: l.x / it.w, v: l.y / it.h }))(local(it, q)) }); }, cancel() {} };
    case "sticky": case "shape": case "text": case "frame": case "card": case "emoji": return putNew(e);
  }
  const hit = hitAt(p);
  if (hit?.type === "comment") {
    const open = () => on.thread(hit.id);
    ui.sel.clear(); A.picked();
    return finger ? slow(moveOne(e, hit, open), pan(e, open)) : moveOne(e, hit, open);
  }
  if (ui.vote?.on) return pan(e, ev => { if (hit && VOTABLE.has(hit.type)) A.vote(hit, ev.shiftKey || ev.altKey ? -1 : 1); });
  const dot = connectDots().find(d => Math.hypot(d.x - S.x, d.y - S.y) < 13);
  if (dot) { const id = [...ui.sel][0]; return newLine(e, { id, side: dot.side }, { from: id, side: dot.side }); }
  const k = handleAt(S.x, S.y, finger ? 18 : 9);
  // 小さく見えている部品は、どこを押しても角に近い。指で中を押したら、大きさを変えずに動かす
  if (k && !(finger && hit && ui.sel.has(hit.id) && hit.type !== "frame" && Math.min(hit.w, hit.h) * cam.z < 90)) {
    if (k.k === "rot") return rotate();
    if (k.dot) { store.begin(); return pullLine(e, [...ui.sel][0], k.k); }
    return resize(e, k);
  }
  if (hit) {
    if (hit.link && badge(hit, p)) return pan(e, () => openLink(hit.link));
    const r = reactions(hit).length && reactAt(hit, p);
    if (r) return pan(e, () => A.react(hit, r.ch));
    const was = ui.sel.has(hit.id), ids = A.mates(hit);
    if (e.shiftKey) { for (const id of ids) was ? ui.sel.delete(id) : ui.sel.add(id); A.picked(); if (was) return { move() {}, up() {}, cancel() {} }; }
    else if (!was && finger) return pan(e, () => A.select(ids));  // 指では、選んである物だけが動く。ほかは、なぞると見る場所が動く
    else if (!was) A.select(ids);
    if (hit.locked) return (finger ? pan : marquee)(e, () => A.select(hit.id));
    const click = () => { if (was && !e.shiftKey && ui.sel.size > 1) A.select(ids.length > 1 && ui.sel.size === ids.length ? hit.id : ids); };
    return hit.type === "mind" && hit.up && ui.sel.size === 1 ? moveBranch(e, hit, click) : moveItems(e, click);
  }
  if (ui.sel.size > 1 && !finger) { const b = selBox(); if (b && p.x > b.x && p.y > b.y && p.x < b.x + b.w && p.y < b.y + b.h && !e.shiftKey) return moveItems(e, () => A.select([])); }
  // 枠の中は画面いっぱいのことが多い。指では、枠の名前か縁を押したときだけ選ぶ
  const blank = () => { const f = !e.shiftKey && !finger && frameAt(p); A.select(f && !f.locked ? [f.id] : []); };
  return finger ? pan(e, blank) : marquee(e, blank);
}
/** 押した所にある、経緯や参考資料の印。印の真上でなければ、選んである部品の角や線の端を優先する。 */
function markFor(e, p) {
  const finger = e.pointerType === "touch";
  return ["select", "hand"].includes(ui.tool) && (markAt(p) || !handleAt(e.clientX, e.clientY, finger ? 18 : 9) && markAt(p, (finger ? 10 : 2) / cam.z)) || null;
}
function reactAt(it, p) { const q = local(it, p); return reactions(it).find(r => q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h); }
const badge = (it, p) => { const q = local(it, p), s = 20 / Math.max(cam.z, .5); return Math.hypot(q.x - it.w + s * .1, q.y - s * .1) < s * .7; };
export const openLink = url => { if (/^https?:\/\//.test(url)) h("a", { href: url, target: "_blank", rel: "noopener noreferrer" }).click(); };  // claude.ai では、window.open が使えない
/** 押したまま少し待ってから動かしたら held、すぐ動かしたら quick。 */
function slow(held, quick) {
  const t = performance.now(); let h = null;
  return { move(e) { h ||= performance.now() - t > 350 ? held : quick; if (h === held) document.body.classList.remove("panning"); h.move(e); }, up(e) { (h || quick).up(e); }, cancel() { quick.cancel(); held.cancel(); } };
}
function moveOne(e, it, click) {
  const p0 = at(e); let on = false;
  const b = box(it), o = { x: b.px, y: b.py };
  return {
    move(e) { if (!on && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 5) return; if (!on) { on = true; store.begin(); } const p = at(e); store.change([[it.id, { on: null, x: o.x + p.x - p0.x, y: o.y + p.y - p0.y }]]); },
    up() {
      if (!on) return click();
      const n = store.get(it.id), t = hitAt({ x: n.x, y: n.y }, i => !["line", "comment", "frame"].includes(i.type));
      if (t) { const l = local(t, n); store.change([[it.id, { on: t.id, u: l.x / t.w, v: l.y / t.h }]]); }
      store.commit();
    }, cancel() { if (on) { store.abort(); } },
  };
}

// ---- 2本の指 ----
// 触れている指の一覧（e.touches）から、毎回、真ん中と開きを出す。道具や帯の上に乗った指も入り、離れた指が残ることもない
let pin = null;
function grip(list) {
  const t = [...list], x = t.reduce((s, p) => s + p.clientX, 0) / t.length, y = t.reduce((s, p) => s + p.clientY, 0) / t.length;
  return { x, y, d: t.reduce((s, p) => s + Math.hypot(p.clientX - x, p.clientY - y), 0) / t.length };
}
const own = t => t.target.closest?.("dialog, .pop, #side");  // 自分で中身を送る所
addEventListener("touchstart", e => {
  if (!store || e.touches.length < 2 || !pin && [...e.touches].some(own)) return;
  if (e.cancelable) e.preventDefault();
  if (!pin) {
    edit.end({ stay: true }); g?.h?.cancel?.(); g = null; halt(); dirty(2);
    if (scrollX || scrollY) scrollTo(0, 0);  // iPhone は、キーボードを閉じたあと画面がずれたまま残ることがある
  }
  pin = grip(e.touches);
}, { passive: false, capture: true });
addEventListener("touchmove", e => {
  if (!pin) return;
  if (e.cancelable) e.preventDefault();
  const n = grip(e.touches), p = toWorld(pin.x, pin.y), z = clamp(cam.z * (pin.d && n.d ? n.d / pin.d : 1), .02, 8);
  on.free(); look(p.x - n.x / z, p.y - n.y / z, z); pin = n;  // 指の真ん中にあった場所を、いまの真ん中へ
}, { passive: false, capture: true });
for (const k of ["touchend", "touchcancel"]) addEventListener(k, e => { if (pin) pin = e.touches.length ? grip(e.touches) : null; }, { capture: true });
addEventListener("gesturestart", e => e.preventDefault(), { passive: false });  // iPhone の、ページごとの拡大

// ---- 受け取る ----
const LIVE = new Set(["pen", "marker", "eraser", "laser"]), SLOP = 10;  // 指は、押しただけでも数ピクセル動く
/** 選んである部品を、指でもう一度押したか。押したら、その文字を書く。 */
function again(e) {
  if (e.pointerType !== "touch" || ui.tool !== "select" || store.readonly || ui.vote?.on || ui.frame || ui.sel.size !== 1) return null;
  const p = at(e), it = !markFor(e, p) && hitAt(p);
  return it && ui.sel.has(it.id) && !it.locked && writes(it) && !(it.link && badge(it, p)) && !(reactions(it).length && reactAt(it, p)) ? it.id : null;
}
cv.addEventListener("pointerdown", e => {
  if (!store) return;
  const finger = e.pointerType === "touch", writing = finger && edit.editing();
  edit.setTouch(finger);
  closePop();
  if (document.activeElement && document.activeElement !== document.body && document.activeElement.id !== "ed") document.activeElement.blur();
  e.preventDefault();
  if (g || pin && finger) return;
  if (writing) { g = { id: e.pointerId, h: { move() {}, up: edit.end, cancel: edit.end } }; return; }  // 書いている間に外を押したら、書き終えるだけにする
  edit.end();
  panned = false; ui.hover = ui.dots = null;
  try { cv.setPointerCapture(e.pointerId); } catch { /* 離したあとに届いた */ }
  g = { id: e.pointerId, sx: e.clientX, sy: e.clientY, h: null, again: again(e), still: finger && !LIVE.has(ui.tool) };
  g.h = down(e);
  if (!g.h) g = null;
  else roll();
  dirty(2);
});
cv.addEventListener("pointermove", e => {
  A.pointer.x = e.clientX; A.pointer.y = e.clientY;
  if (pin && e.pointerType === "touch") return;
  if (g?.id === e.pointerId) {
    if (g.still && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < SLOP) return;
    g.still = false; lastEvt = e; g.h.move(e);
  }
  else if (!g) hoverAt(e);
  on.emit("cursor", at(e));
});
const finish = (e, how) => {
  if (g?.id !== e.pointerId) return;
  const h = g.h, it = how === "up" && g.still && g.again && store.get(g.again);
  if (how === "up" && !it) h.up(e); else h.cancel?.();
  g = null; lastEvt = null; dirty(2);
  if (it) write(it, at(e));
};
// 指を離したときの動きは touchend で行う。iPhone は、touchend の中で入力欄を選ばないとキーボードが出ない
let late = null;
const settle = () => { const f = late; late = null; f?.(); };
cv.addEventListener("pointerup", e => {
  if (e.pointerType !== "touch" || g?.id !== e.pointerId) return finish(e, "up");
  late = () => finish(e, "up"); setTimeout(settle);
});
// ボードの上の指は、全部ここで受ける。ブラウザーの動き（勢いのあるスクロール、長押し、あとから出たボタンへの click）は起こさない
cv.addEventListener("touchstart", e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
cv.addEventListener("touchend", e => { if (e.cancelable) e.preventDefault(); settle(); }, { passive: false });
cv.addEventListener("pointercancel", e => finish(e, "cancel"));
cv.addEventListener("pointerleave", () => { if (!g) { ui.hover = null; ui.ghost = null; dirty(2); on.emit("away"); } });
function roll() {  // 画面の端まで引っぱったら、見る場所を動かす
  if (!g) return;
  if (lastEvt && ["move", "box", "line", "size", "new"].includes(ui.drag)) {
    const m = 28, e = lastEvt, dx = e.clientX < m ? -1 : e.clientX > innerWidth - m ? 1 : 0, dy = e.clientY < m ? -1 : e.clientY > innerHeight - m ? 1 : 0;
    if (dx || dy) { look(cam.x + dx * 9 / cam.z, cam.y + dy * 9 / cam.z, cam.z); g.h.move(e); }
  }
  requestAnimationFrame(roll);
}
const CURSOR = { nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize", n: "ns-resize", s: "ns-resize", e: "ew-resize", w: "ew-resize", rot: "grab", a: "move", b: "move" };
function hoverAt(e) {
  if (e.pointerType === "touch") return;
  const p = at(e);
  let cur = "", hov = null, dots = null;
  if (markFor(e, p)) { if (ui.hover || ui.dots) { ui.hover = ui.dots = null; dirty(2); } cv.style.cursor = "pointer"; return; }
  if (ui.tool === "select" && !ui.frame) {
    if (!store.readonly) { dots = connectDots().find(d => Math.hypot(d.x - e.clientX, d.y - e.clientY) < 13)?.side || null; }
    const k = !dots && handleAt(e.clientX, e.clientY), it = !k && !dots && hitAt(p);
    if (dots) cur = "pointer";
    else if (k) { const r = ((selBox().r || 0) % 180 + 180) % 180, turn = ["ew-resize", "nwse-resize", "ns-resize", "nesw-resize"], b = turn.indexOf(CURSOR[k.k]); cur = b < 0 ? CURSOR[k.k] : turn[(b + Math.round(r / 45)) % 4]; }
    else if (it) { hov = it.type === "comment" ? null : it.id; cur = ui.vote?.on ? (VOTABLE.has(it.type) ? "pointer" : "") : it.type === "comment" || it.link && badge(it, p) || reactAt(it, p) ? "pointer" : it.locked || store.readonly ? "" : "move"; }
  } else if ((ui.tool === "sticky" || ui.tool === "emoji") && !ui.frame) {
    const d = { ...defaults(ui.tool), ...ui.toolOpt }; ui.ghost = { ...d, x: p.x - d.w / 2, y: p.y - d.h / 2, faint: 1 }; dirty(2);
  } else if (ui.tool === "line") { const h = attach(p); ui.over = h && { id: h.end.id, p: h.p }; dirty(2); }
  if (hov !== ui.hover || dots !== ui.dots) { ui.hover = hov; ui.dots = dots; dirty(2); }
  cv.style.cursor = cur;
}
const writes = it => EDITABLE.has(it.type) || ["line", "frame", "table"].includes(it.type);
function write(it, p) {
  if (it.type === "card") on.card(it.id);
  else if (it.type === "table") { const c = cellAt(it, p); if (c) edit.begin(it.id, { cell: c }); }
  else if (writes(it)) edit.begin(it.id, { all: it.type === "frame" });
}
cv.addEventListener("dblclick", e => {
  if (ui.tool !== "select" || store.readonly || ui.vote?.on || ui.frame) return;
  const p = at(e), it = hitAt(p);
  if (markFor(e, p)) return;
  if (!it) { const d = defaults("sticky"), id = A.add({ ...d, x: p.x - d.w / 2, y: p.y - d.h / 2 }); return edit.begin(id); }
  if (it.type === "comment" || edit.byTouch()) return;  // 指は、again で受けている
  A.select(it.id); write(it, p);
});
export function cellAt(it, p) {
  const q = local(it, p), t = tableGeo(it), r = t.rows.find(r => q.y >= r.y && q.y < r.y + r.h), c = t.cols.find(c => q.x >= c.x && q.x < c.x + c.w);
  return r && c ? `${r.i}:${c.i}` : null;
}
cv.addEventListener("wheel", e => {
  e.preventDefault();
  closePop(); on.free();
  const k = e.deltaMode === 1 ? 33 : 1, dx = e.deltaX * k, dy = e.deltaY * k;
  if (ui.frame) return;
  // 指でなぞる板は細かい値で届く。回すホイールは大きな整数で届くので、拡大と縮小に使う
  const wheel = !e.ctrlKey && !dx && Math.abs(dy) >= 60 && Number.isInteger(e.deltaY);
  if (e.ctrlKey || e.metaKey || wheel && !e.shiftKey) zoomAt(e.clientX, e.clientY, Math.exp(-clamp(dy, -120, 120) * (e.ctrlKey && !wheel && Math.abs(dy) < 60 ? .012 : .0018)));
  else look(cam.x + (e.shiftKey ? dy || dx : dx) / cam.z, cam.y + (e.shiftKey ? 0 : dy) / cam.z, cam.z);
}, { passive: false });
cv.addEventListener("contextmenu", e => {
  e.preventDefault();
  if (panned || store.readonly || ui.frame) return;
  const it = hitAt(at(e));
  if (it && !ui.sel.has(it.id)) A.select(it.locked ? it.id : A.mates(it));
  else if (!it && !(ui.sel.size > 1)) A.select([]);
  on.menu(e.clientX, e.clientY);
});
addEventListener("dragover", e => e.preventDefault());
addEventListener("drop", e => {
  e.preventDefault();
  const files = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith("image/"));
  if (files.length && !store.readonly) A.addImages(files, toWorld(e.clientX, e.clientY));
});

// ---- キーボード ----
const busy = () => { const a = document.activeElement; return document.querySelector("dialog[open]") || a && a.matches("input,textarea,select,[contenteditable]") && !edit.isArmed(); };
const TOOL = { v: "select", h: "hand", n: "sticky", t: "text", s: "shape", l: "line", p: "pen", m: "marker", e: "eraser", f: "frame", c: "comment", k: "laser", d: "card" };
let nudge = null, nudgeT = 0;  // 続けて押した矢印キーを、1回分にまとめる
addEventListener("keydown", e => {
  if (!store || busy()) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), stop = () => e.preventDefault(), one = ui.sel.size === 1 && selected()[0], armed = edit.isArmed();
  if (e.isComposing || e.keyCode === 229) return;
  if (ui.frame) { if (["arrowright", " ", "pagedown", "enter"].includes(k)) { stop(); on.present("next"); } else if (["arrowleft", "pageup", "backspace"].includes(k)) { stop(); on.present("prev"); } else if (k === "escape") on.present("end"); else if (k === "k") setTool(ui.tool === "laser" ? "select" : "laser"); return; }
  if (k === "escape") { stop(); if (closePop()) return; if (g) { g.h.cancel?.(); g = null; dirty(); return; } if (ui.tool !== "select") return setTool("select"); A.select([]); return; }
  if (k === " ") { stop(); if (!space) { space = true; document.body.classList.add("space"); } return; }
  if (mod) {
    const ro = store.readonly, map = {
      z: () => !ro && (e.shiftKey ? jump(store.redo()) : jump(store.undo())), y: () => !ro && jump(store.redo()),
      a: () => A.select(store.sorted.filter(i => !i.locked && i.type !== "comment").map(i => i.id)), d: () => !ro && A.duplicate(),
      g: () => !ro && (e.shiftKey ? A.ungroup() : A.group()), b: () => !ro && A.toggleStyle("b"), i: () => !ro && A.toggleStyle("i"), u: () => !ro && A.toggleStyle("u"),
      f: () => on.side("search"), l: () => !ro && e.shiftKey && A.lock(!selected().every(i => i.locked)), k: () => !ro && on.side("link"),
      "0": () => zoomAt(innerWidth / 2, innerHeight / 2, 1 / cam.z), "=": () => zoomAt(innerWidth / 2, innerHeight / 2, 1.25), "+": () => zoomAt(innerWidth / 2, innerHeight / 2, 1.25), ";": () => zoomAt(innerWidth / 2, innerHeight / 2, 1.25), "-": () => zoomAt(innerWidth / 2, innerHeight / 2, .8), s: () => toast("変更は自動で保存されています。"),
    };
    if (e.altKey && k === "c") { stop(); return A.copyLook(); }
    if (e.altKey && k === "v") { stop(); return !ro && A.pasteLook(); }
    if (map[k]) { stop(); map[k](); }
    return;
  }
  if (store.readonly) { if (k === "h" || k === "v") setTool(TOOL[k]); return; }
  if (e.key === "Delete" || e.key === "Backspace") { stop(); return A.remove(); }
  if (e.key.startsWith("Arrow")) {
    stop();
    const s = (e.shiftKey ? 24 : 1), dx = e.key === "ArrowRight" ? s : e.key === "ArrowLeft" ? -s : 0, dy = e.key === "ArrowDown" ? s : e.key === "ArrowUp" ? -s : 0;
    if (!ui.sel.size) return look(cam.x + dx * 40 / cam.z / (e.shiftKey ? 8 : 1), cam.y + dy * 40 / cam.z / (e.shiftKey ? 8 : 1), cam.z);
    if (one?.type === "mind" && !e.shiftKey) return walkMind(one, e.key);
    if (!nudge || store.txn !== nudge) nudge = store.begin();
    clearTimeout(nudgeT); nudgeT = setTimeout(() => { if (nudge && store.txn === nudge) store.commit(); nudge = null; }, 500);
    store.change(A.withContents([...ui.sel]).map(store.get).filter(i => !i.locked && !(i.type === "mind" && i.up)).flatMap(i => i.type === "line" ? (n => Object.keys(n).length ? [[i.id, n]] : [])(Object.fromEntries(["a", "b"].filter(q => !i[q]?.id).map(q => [q, { ...i[q], x: i[q].x + dx, y: i[q].y + dy }]))) : [[i.id, { x: i.x + dx, y: i.y + dy }]]));
    return;
  }
  if (e.key === "Tab" && one) { stop(); return next(one.id, "tab"); }
  if (e.key === "Enter" && one) {
    stop();
    if (one.type === "mind" && one.up && !e.shiftKey) return A.addNode(one.id, "sibling");
    if (one.type === "card") return on.card(one.id);
    if (one.type === "table") return edit.begin(one.id, { cell: `${one.rows[0].i}:${one.cols[0].i}` });
    return edit.begin(one.id);
  }
  if (e.key === "F2" && one) { stop(); return edit.begin(one.id); }
  if (armed) return;  // 1つ選んでいるときの文字は、その部品に書く
  if (k === "!" || e.shiftKey && e.code === "Digit1") return fitAll();
  if (k === '"' || k === "@" || e.shiftKey && e.code === "Digit2") { const b = selBox(); return b && goto(b); }
  if (k === "]") return A.order(e.shiftKey ? "front" : "up");
  if (k === "[") return A.order(e.shiftKey ? "back" : "down");
  if (k === "?") return on.help();
  if (k === "+" || k === "=") return zoomAt(innerWidth / 2, innerHeight / 2, 1.25);
  if (k === "-") return zoomAt(innerWidth / 2, innerHeight / 2, .8);
  if (TOOL[k] && !e.altKey) { stop(); setTool(TOOL[k]); }
});
addEventListener("keyup", e => { if (e.key === " ") { space = false; document.body.classList.remove("space"); } });
addEventListener("blur", () => { space = false; document.body.classList.remove("space"); });
export const jump = ids => { if (!ids) return; for (const id of [...ui.sel]) if (!store.get(id)) ui.sel.delete(id); A.picked(); };
function walkMind(it, key) {
  const all = [...store.items.values()].filter(i => i.type === "mind" && !i.hid), side = key === "ArrowLeft" ? -1 : 1;
  if (key === "ArrowLeft" || key === "ArrowRight") {
    if (it.up && it.dir !== side) return A.select(it.up);
    const kids = all.filter(i => i.up === it.id && i.dir === side).sort((a, b) => a.y - b.y);
    if (kids.length) A.select(kids[kids.length >> 1].id);
  } else {
    const kin = all.filter(i => i.up && i.up === it.up && i.dir === it.dir).sort((a, b) => a.y - b.y), n = kin.findIndex(i => i.id === it.id) + (key === "ArrowUp" ? -1 : 1);
    if (kin[n]) A.select(kin[n].id);
  }
}
/** 書き終えて次へ。付箋は隣に新しい1枚、表は次のます、枝は次の枝。 */
export function next(id, how, cell) {
  const it = store.get(id);
  if (!it) return;
  if (it.type === "mind") return A.addNode(id, how === "enter" ? "sibling" : "child");
  if (it.type === "table" && cell) {
    const [r, c] = cell.split(":"), y = it.rows.findIndex(v => v.i === r), x = it.cols.findIndex(v => v.i === c), n = it.cols.length;
    let i = y * n + x + (how === "back" ? -1 : how === "enter" ? n : 1);
    if (i < 0) return;
    if (i >= n * it.rows.length) { if (how === "enter") return; const row = { i: uid().slice(0, 5), h: 44 }; store.change([[id, { rows: [...it.rows, row], ...sized({ ...it, rows: [...it.rows, row] }) }]]); }
    const t = store.get(id);
    return edit.begin(id, { cell: `${t.rows[Math.floor(i / n)].i}:${t.cols[i % n].i}`, all: true });
  }
  if (it.type === "sticky") {
    let x = it.x + it.w + 20;
    while (store.sorted.some(o => o.type === "sticky" && Math.abs(o.x - x) < 10 && Math.abs(o.y - it.y) < 10)) x += it.w + 20;
    const n = A.add({ type: "sticky", x, y: it.y, w: it.w, h: it.h, color: it.color, ...(it.font ? { font: it.font } : {}) });
    const s = toScreen(x + it.w, it.y);
    if (s.x > innerWidth - 40) look(cam.x + (it.w + 20), cam.y, cam.z);
    return edit.begin(n);
  }
  if (it.type === "shape" && how === "tab") edit.begin(A.neighbor(id, "r"));
}
edit.hooks.next = next;
edit.hooks.key = k => A.toggleStyle(k);

document.addEventListener("copy", e => { if (!busy() && ui.sel.size && !ui.edit) A.copyTo(e); });
document.addEventListener("cut", e => { if (!busy() && ui.sel.size && !ui.edit && !store.readonly && A.copyTo(e)) A.remove(); });
document.addEventListener("paste", e => { if (!busy() && !ui.edit && !store.readonly) A.paste(e); });
