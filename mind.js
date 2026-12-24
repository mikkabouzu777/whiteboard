// マインドマップの並べ方。覚えておくのは中心の位置と親子だけで、枝の位置はそのつど計算する。
import { flow, LH } from "./text.js";

const GAP_X = 56, GAP_Y = 14;
export const LEVEL = [{ fs: 22, px: 22, py: 12, b: 1 }, { fs: 16, px: 14, py: 8 }, { fs: 15, px: 6, py: 4 }];
export const levelOf = lv => LEVEL[Math.min(lv, 2)];
const BRANCH = ["#007AFF", "#34C759", "#FF9500", "#AF52DE", "#FF2D78", "#00A3B4", "#A2845E"];

export function sizeOf(it, lv) {
  const s = levelOf(lv), st = { b: it.b ?? s.b, i: it.i, font: it.font }, f = flow(it.text || " ", st, s.fs, 320);
  return { w: Math.max(f.w, s.fs * 1.5) + s.px * 2, h: Math.max(f.h, s.fs * LH) + s.py * 2 };
}
/** 全部のマインドマップを並べ直し、位置の変わった部品だけを新しい物に置き換える。 */
export function layoutMind(items) {
  const kids = new Map(), roots = [], real = id => items.get(id)?.type === "mind";
  const ring = it => { let p = it, low = it.id; for (let n = 0; n < 500; n++) { p = items.get(p.up); if (!p) return false; if (p.id < low) low = p.id; if (p === it) return low === it.id; } return false; };
  // 親が消えた枝と、2人が同時に移して親子が輪になった枝は、中心として扱う。親が戻れば、またつながる
  for (const it of [...items.values()]) if (it.type === "mind" && it.lost && !it.up && real(it.lost)) { const { lost, ...o } = it; items.set(it.id, { ...o, up: lost }); }
  for (const it of [...items.values()]) if (it.type === "mind" && it.up && (!real(it.up) || ring(it))) { const { up, ...o } = it; items.set(it.id, { ...o, lost: up }); }
  let n = 0;
  for (const it of [...items.values()]) if (it.type === "mind" && !it.up && !(Number.isFinite(it.x) && Number.isFinite(it.y))) items.set(it.id, { ...it, x: 0, y: 70 * n++ });
  for (const it of items.values()) if (it.type === "mind") {
    if (it.up && items.get(it.up)?.type === "mind") (kids.get(it.up) || kids.set(it.up, []).get(it.up)).push(it);
    else roots.push(it);
  }
  for (const k of kids.values()) k.sort((a, b) => (a.ord || 0) - (b.ord || 0) || (a.id < b.id ? -1 : 1));
  const put = (it, d) => { for (const k in d) if (it[k] !== d[k]) { items.set(it.id, { ...it, ...d }); return; } };
  const seen = new Set();
  const measure = (it, lv) => {
    if (seen.has(it.id)) return null;  // 親子が輪になっていたら、そこで止める
    seen.add(it.id);
    const s = sizeOf(it, lv), c = (kids.get(it.id) || []).map(k => measure(k, lv + 1)).filter(Boolean);
    return { it, lv, ...s, c };
  };
  const tall = n => n.t ??= n.it.fold || !n.c.length ? n.h : Math.max(n.h, n.c.reduce((a, k) => a + tall(k) + GAP_Y, -GAP_Y));
  const hide = n => n.c.forEach(k => { put(k.it, { hid: true, w: k.w, h: k.h }); hide(k); });
  const spread = (list, x, cy, dir, color) => {
    let y = cy - list.reduce((a, k) => a + tall(k) + GAP_Y, -GAP_Y) / 2;
    for (const k of list) {
      const t = tall(k), nx = dir > 0 ? x : x - k.w, bc = color || k.it.color || BRANCH[k.n % BRANCH.length], many = k.c.length;
      put(k.it, { x: nx, y: y + (t - k.h) / 2, w: k.w, h: k.h, lv: k.lv, bc, dir, hid: false, many });
      if (k.it.fold) hide(k); else spread(k.c, dir > 0 ? nx + k.w + GAP_X : nx - GAP_X, y + t / 2, dir, bc);
      y += t + GAP_Y;
    }
  };
  for (const r of roots) {
    const n = measure(r, 0);
    n.c.forEach((k, i) => k.n = i);
    put(r, { w: n.w, h: n.h, lv: 0, bc: r.color || "#1D1D1F", dir: 0, hid: false, many: n.c.length });
    if (r.fold) { hide(n); continue; }
    const cy = r.y + n.h / 2;
    spread(n.c.filter(k => k.it.side !== -1), r.x + n.w + GAP_X, cy, 1);
    spread(n.c.filter(k => k.it.side === -1), r.x - GAP_X, cy, -1);
  }
}
export const DERIVED = ["lv", "bc", "dir", "hid", "many", "lost"];
export function descendants(items, id) {
  const out = [], walk = up => { for (const it of items.values()) if (it.type === "mind" && it.up === up && !out.includes(it.id)) { out.push(it.id); walk(it.id); } };
  walk(id);
  return out;
}
export const rootOf = (items, it) => { let n = 0; while (it?.up && items.get(it.up) && n++ < 200) it = items.get(it.up); return it; };
