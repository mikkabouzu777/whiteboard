// 部品の中で、文字をどこに・どの大きさで置くか。描くときと、書き直すときの両方で使う。
import { fit, flow, LH } from "./text.js";
import { inkOn, inner, innerScale } from "./shapes.js";
import { levelOf } from "./mind.js";
import { lineGeo } from "./route.js";

const style = (it, d = {}) => ({ b: it.b ?? d.b, i: it.i, u: it.u, s: it.s, font: it.font, al: it.al ?? d.al ?? "c", va: it.va ?? d.va ?? "m" });
export const TAG_H = 22;
export const STATUS = { todo: ["未着手", "#8E8E93"], doing: ["進行中", "#007AFF"], done: ["完了", "#1E9E4A"] };

const tables = new WeakMap();
export function tableGeo(it) {
  let g = tables.get(it);
  if (g) return g;
  let x = 0, y = 0;
  const cols = it.cols.map(c => { const o = { ...c, x }; x += c.w; return o; });
  const rows = it.rows.map((r, n) => {
    let hh = r.h;
    for (const c of cols) { const t = it.cells?.[`${r.i}:${c.i}`]; if (t) hh = Math.max(hh, flow(t, { b: n === 0 && it.head !== 0, font: it.font }, it.fs || 14, c.w - 20).h + 16); }
    const o = { ...r, y, h: hh }; y += hh; return o;
  });
  tables.set(it, g = { cols, rows, w: x, h: y });
  return g;
}
const cards = new WeakMap();
export function cardGeo(it) {
  let g = cards.get(it);
  if (g) return g;
  const st = { b: 1, font: it.font, al: "l", va: "t" }, sd = { font: it.font, al: "l", va: "t" }, w = it.w - 32;
  const t = flow(it.text || "題名", st, 15, w), d = it.desc ? flow(it.desc, sd, 13, w) : null;
  const dl = d ? Math.min(d.lines.length, 4) : 0;
  let y = 16;
  const title = { x: 16, y, w, h: t.h }; y += t.h;
  const desc = d && { x: 16, y: y + 4, w, h: dl * 13 * LH, text: d.lines.slice(0, 4).map((l, i) => i === 3 && d.lines.length > 4 ? l.s.slice(0, -1) + "…" : l.s).join("\n") };
  if (d) y += 4 + desc.h;
  g = { title, desc, foot: y + 10, h: y + 10 + 24 + 12, st, sd };
  cards.set(it, g);
  return g;
}
/** 文字を置く箱（部品の左上を 0,0 とする）。文字を持たない部品は null。 */
export function textBox(it, cell, get) {
  switch (it.type) {
    case "sticky": {
      const m = Math.min(it.w, it.h), pad = Math.max(6, m * .07), st = style(it);
      const box = { x: pad, y: pad, w: it.w - pad * 2, h: it.h - pad * 2 - (it.tags?.length ? TAG_H : 0) };
      return { ...box, st, max: m * .2, fs: it.fs || fit(it.text || "", st, box.w, box.h, m * .2), text: it.text, color: it.tc || inkOn(it.color) };
    }
    case "shape": {
      const box = inner(it.kind, it.w, it.h), st = style(it), max = Math.max(12, Math.min(26, Math.min(it.w, it.h) * .2));
      return { ...box, st, max, fs: it.fs || fit(it.text || "", st, box.w, box.h, max), text: it.text, color: it.tc || inkOn(it.fill) };
    }
    case "text": return { x: 0, y: 0, w: it.w, h: it.h, st: style(it, { al: "l", va: "t" }), fs: it.fs || 20, text: it.text, color: it.tc || inkOn(it.bg), free: it.auto };
    case "mind": { const s = levelOf(it.lv || 0); return { x: 0, y: 0, w: it.w, h: it.h, st: style(it, { b: s.b }), fs: s.fs, text: it.text, color: it.tc || (it.lv === 0 ? inkOn(it.bc) : "#1D1D1F"), free: true }; }
    case "card": { const g = cardGeo(it); return { ...g.title, st: g.st, fs: 15, text: it.text, color: "#1D1D1F" }; }
    case "table": {
      if (!cell) return null;
      const g = tableGeo(it), [ri, ci] = cell.split(":"), r = g.rows.find(v => v.i === ri), c = g.cols.find(v => v.i === ci);
      if (!r || !c) return null;
      const head = r === g.rows[0] && it.head !== 0;
      return { x: c.x + 10, y: r.y, w: c.w - 20, h: r.h, st: { font: it.font, al: it.al ?? "l", va: "m", b: head }, fs: it.fs || 14, text: it.cells?.[cell], color: "#1D1D1F" };
    }
    case "line": {
      const g = lineGeo(it, get), st = style(it), fs = it.fs || 14, f = flow(it.text || " ", st, fs, 220), w = Math.max(f.w, 10) + 14, h = f.h + 6;
      return { x: g.mid.x - w / 2, y: g.mid.y - h / 2, w, h, st, fs, text: it.text, color: it.tc || "#1D1D1F", pad: 7 };
    }
  }
  return null;
}
/** 文字が変わったあとの、部品の大きさ。変わらなければ空。 */
export function sized(it) {
  const out = {}, set = (k, v) => { if (Math.abs((it[k] || 0) - v) > .01) out[k] = v; };
  if (it.type === "text") {
    const st = style(it, { al: "l" }), fs = it.fs || 20;
    if (it.auto) {
      const f = flow(it.text || " ", st, fs, Infinity), w = Math.max(f.w + 2, fs * .6);
      set("w", w); set("h", f.h);
      if (st.al === "c") set("x", it.x + (it.w - w) / 2); else if (st.al === "r") set("x", it.x + it.w - w);
    } else set("h", flow(it.text || " ", st, fs, it.w).h);
  } else if (it.type === "card") set("h", cardGeo(it).h);
  else if (it.type === "table") { const g = tableGeo(it); set("w", g.w); set("h", g.h); }
  else if (it.type === "shape" && it.fs) {
    const b = inner(it.kind, it.w, it.h), need = flow(it.text || " ", style(it), it.fs, b.w).h;
    if (need > b.h) set("h", it.h + (need - b.h) / innerScale(it.kind)[1]);
  }
  return out;
}
export const EDITABLE = new Set(["sticky", "shape", "text", "mind", "card"]);
export const label = it => (it.type === "frame" ? it.title : it.type === "table" ? Object.values(it.cells || {}).join(" ") : it.type === "card" ? [it.text, it.desc, it.who].filter(Boolean).join(" ") : it.type === "comment" ? Object.values(it.msgs || {}).map(m => m.text).join(" ") : it.text) || "";
