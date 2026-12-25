// 部品を描く。画面でも、書き出しでも、同じ物を使う。
import { cardGeo, STATUS, TAG_H, tableGeo, textBox } from "./boxes.js";
import { FONTS, flow, paint } from "./text.js";
import { inkOn, shapePath } from "./shapes.js";
import { lineGeo, spin } from "./route.js";
import { levelOf } from "./mind.js";
import { url } from "./net.js";

export const pics = new Map();
let onPic = () => {};
export const whenPic = f => { onPic = f; };
export function pic(src) {
  let p = pics.get(src);
  if (!p) {
    pics.set(src, p = { img: new Image(), ok: false });
    p.ready = new Promise(done => {
      p.img.onload = () => { p.ok = true; onPic(); done(); };
      p.img.onerror = () => { p.bad = true; onPic(); done(); };
    });
    if (!/^\/f\/[\w-]+\/[\w.]+$/.test(src)) { p.bad = true; return p; }  // このアプリに入れた画像だけを読む
    const u = url(src);
    if (typeof u === "string") p.img.src = u; else u.then(x => { p.img.src = x; }, () => p.img.onerror());
  }
  return p;
}

const shade = (() => {  // 付箋とカードの影。角の丸みごとに1枚だけ作って、伸ばして使う
  const made = {};
  return r => {
    if (made[r]) return made[r];
    const c = made[r] = document.createElement("canvas"), box = () => { x.beginPath(); x.roundRect(30, 30, 140, 140, r); x.fill(); }; c.width = c.height = 200;
    const x = c.getContext("2d");
    x.shadowColor = "rgba(0,0,0,.30)"; x.shadowBlur = 16; x.shadowOffsetY = 7; x.fillStyle = "#000"; box();
    x.shadowColor = "transparent"; x.globalCompositeOperation = "destination-out"; box();
    return c;
  };
})();
function shadow(ctx, w, h, r = 0) {
  const m = Math.min(30, Math.min(w, h) * .2), s = shade(r);
  // 9つに分けて置く。角の形が、部品の縦横の比で崩れない
  const a = [0, 45, 155, 200], X = [-m, m / 2, w - m / 2, w + m], Y = [-m, m / 2, h - m / 2, h + m];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) ctx.drawImage(s, a[i], a[j], a[i + 1] - a[i], a[j + 1] - a[j], X[i], Y[j], X[i + 1] - X[i], Y[j + 1] - Y[j]);
}
const DASH = { 1: w => [w * 3, w * 2.5], 2: w => [.01, w * 2.2] };
function stroke(ctx, color, w, dash) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineJoin = "round"; ctx.lineCap = dash === 2 ? "round" : "butt";
  ctx.setLineDash(dash ? DASH[dash](w) : []);
}
function cap(ctx, kind, p, from, color, w) {  // 線の端の印
  if (!kind || kind === "none") return;
  const a = Math.atan2(p.y - from.y, p.x - from.x), s = 6 + w * 2.6;
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(a); ctx.setLineDash([]);
  ctx.fillStyle = ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  if (kind === "arrow") { ctx.moveTo(-s, -s * .62); ctx.lineTo(0, 0); ctx.lineTo(-s, s * .62); ctx.stroke(); }
  else if (kind === "tri") { ctx.moveTo(-s, -s * .55); ctx.lineTo(0, 0); ctx.lineTo(-s, s * .55); ctx.closePath(); ctx.fill(); }
  else if (kind === "dot") { ctx.arc(-s * .3, 0, s * .36, 0, 7); ctx.fill(); }
  else if (kind === "bar") { ctx.moveTo(0, -s * .6); ctx.lineTo(0, s * .6); ctx.stroke(); }
  else if (kind === "many") { ctx.moveTo(0, -s * .6); ctx.lineTo(-s, 0); ctx.lineTo(0, s * .6); ctx.stroke(); }
  ctx.restore();
}
export function trace(ctx, g, r = 10) {
  ctx.beginPath();
  if (g.curve) { const [a, b, c, d] = g.curve; ctx.moveTo(a.x, a.y); ctx.bezierCurveTo(b.x, b.y, c.x, c.y, d.x, d.y); return; }
  const p = g.pts;
  ctx.moveTo(p[0].x, p[0].y);
  for (let i = 1; i < p.length - 1; i++) {
    const l = Math.min(Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y), Math.hypot(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y)) / 2;
    ctx.arcTo(p[i].x, p[i].y, p[i + 1].x, p[i + 1].y, Math.min(r, l));
  }
  ctx.lineTo(p.at(-1).x, p.at(-1).y);
}
const strokes = new WeakMap();
export function penPath(it) {
  let p = strokes.get(it.pts);
  if (p) return p;
  p = new Path2D();
  const a = it.pts;
  p.moveTo(a[0], a[1]);
  if (a.length < 5) p.lineTo(a[2] ?? a[0] + .01, a[3] ?? a[1]);
  else {
    for (let i = 2; i < a.length - 2; i += 2) p.quadraticCurveTo(a[i], a[i + 1], (a[i] + a[i + 2]) / 2, (a[i + 1] + a[i + 3]) / 2);
    p.lineTo(a.at(-2), a.at(-1));
  }
  strokes.set(it.pts, p);
  return p;
}
export const reactions = it => {
  const n = new Map();
  for (const k in it.reacts || {}) { const e = k.slice(0, k.lastIndexOf(":")); (n.get(e) || n.set(e, []).get(e)).push(k.slice(k.lastIndexOf(":") + 1)); }
  return [...n].map(([ch, who], i) => ({ ch, who, x: 6 + i * 48, y: it.h - 10, w: 44, h: 24 }));
};
/** 経緯を開く下矢印の場所。部品の右下の内側に、小さく出す。 */
const whyBox = (it, zoom) => { const k = 1 / Math.max(zoom, .7), w = 22 * k, h = 18 * k; return { x: it.w - w - 4 * k, y: it.h - h - 2 * k, w, h, k }; };
const hasWhy = (it, zoom) => !!it.why && !!it.w && it.w * zoom >= 44;
/** 参考資料の印の場所。文字の右どなり。ほかの部品では、右上のふちに乗せる。 */
const refsBox = (it, zoom) => { const k = 1 / Math.max(zoom, .7), w = (count(it) > 9 ? 48 : 41) * k, h = 22 * k; return it.type === "text" ? { x: it.w + 10 * k, y: (it.h - h) / 2, w, h, k } : { x: it.w - w - (it.link ? 30 : 14) * k, y: -h / 2, w, h, k }; };
/** 参考資料。ウェブの番地だけを使い、古い順に並べる。 */
export const refsOf = it => Object.entries(it?.refs || {}).filter(([, r]) => typeof r?.u === "string" && /^https?:\/\/./.test(r.u)).sort((a, b) => (a[1].o || 0) - (b[1].o || 0));
const count = it => it.refs ? refsOf(it).length : 0, hasRefs = (it, zoom) => zoom >= .25 && !!it.w && count(it) > 0;
/** 部品に付く、押すと面が開く印。 */
export const MARKS = { why: { box: whyBox, has: hasWhy }, refs: { box: refsBox, has: hasRefs } };
const BOOK = new Path2D("M10 5.6C8.5 4.4 6.3 4 3.5 4.2v10.4c2.8-.2 5 .2 6.5 1.4 1.5-1.2 3.7-1.6 6.5-1.4V4.2C13.7 4 11.5 4.4 10 5.6zM10 5.6V16");
export const votesOf = (it, sid, uid) => { let n = 0; for (const k in it.votes || {}) { const [s, u] = k.split(":"); if (s === sid && (!uid || u === uid)) n += it.votes[k]; } return n; };
export const VOTABLE = new Set(["sticky", "shape", "card", "image", "text", "mind"]);

/** ctx はボードの座標に合わせてある。env: {zoom, get, edit, cell, vote, uid, plain}。 */
export function drawItem(ctx, it, env) {
  const { zoom, get } = env, editing = env.edit === it.id;
  if (it.type === "line") return drawLine(ctx, it, env, editing);
  if (it.type === "comment") return env.plain ? null : drawPin(ctx, it, env);
  ctx.save();
  if (it.r) { ctx.translate(it.x + it.w / 2, it.y + it.h / 2); ctx.rotate(it.r * Math.PI / 180); ctx.translate(-it.w / 2, -it.h / 2); }
  else ctx.translate(it.x, it.y);
  const { w, h } = it;
  if (it.op != null) ctx.globalAlpha = it.op;
  switch (it.type) {
    case "frame": {
      ctx.fillStyle = it.fill || "#FFFFFF";
      if (it.fill !== "none") ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#C7C7CC"; ctx.lineWidth = 1 / Math.min(zoom, 1.5); ctx.strokeRect(0, 0, w, h);
      const fs = 13 / zoom;
      if (!env.plain && !editing && w * zoom > 30) {
        ctx.font = `500 ${fs}px ${FONTS.g}`; ctx.fillStyle = "#6E6E73"; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
        if (h * zoom > 40) { ctx.save(); ctx.beginPath(); ctx.rect(0, -fs * 2, w, fs * 2); ctx.clip(); ctx.fillText(it.title || "枠", 0, -fs * .6); ctx.restore(); }
      }
      break;
    }
    case "sticky": {
      if (zoom * w > 24) shadow(ctx, w, h);
      ctx.fillStyle = it.color || "#FFE680"; ctx.fillRect(0, 0, w, h);
      if (it.color === "#FFFFFF") { ctx.strokeStyle = "#E5E5EA"; ctx.lineWidth = 1; ctx.strokeRect(.5, .5, w - 1, h - 1); }
      let x = Math.max(6, Math.min(w, h) * .07);
      for (const t of it.tags || []) {
        const f = flow(t, { b: 1 }, 11, Infinity), tw = Math.min(f.w + 14, w - x - 6);
        if (tw < 20) break;
        ctx.fillStyle = "rgba(0,0,0,.62)"; ctx.beginPath(); ctx.roundRect(x, h - TAG_H - 4, tw, 18, 9); ctx.fill();
        paint(ctx, t, { b: 1 }, 11, { x, y: h - TAG_H - 4, w: tw, h: 18, free: true }, "#fff", zoom);
        x += tw + 4;
      }
      break;
    }
    case "shape": {
      const s = shapePath(it.kind, w, h);
      if (it.fill && it.fill !== "none" && !s.open) { ctx.fillStyle = it.fill; ctx.fill(s.path); }
      if (it.stroke && it.stroke !== "none" && it.sw !== 0) {
        stroke(ctx, it.stroke, it.sw || 2, it.dash);
        if (!s.open) ctx.stroke(s.path);
        if (s.lines) ctx.stroke(s.lines);
      }
      break;
    }
    case "text": if (it.bg && it.bg !== "none") { ctx.fillStyle = it.bg; ctx.beginPath(); ctx.roundRect(-8, -4, w + 16, h + 8, 6); ctx.fill(); } break;
    case "pen": {
      ctx.save();
      const sx = w / (it.ow || 1), sy = h / (it.oh || 1);
      ctx.scale(sx || 1, sy || 1);
      ctx.strokeStyle = it.color; ctx.lineWidth = it.sw; ctx.lineCap = it.hl ? "butt" : "round"; ctx.lineJoin = "round";
      if (it.hl) { ctx.globalAlpha *= .45; ctx.globalCompositeOperation = "multiply"; }
      ctx.stroke(penPath(it));
      ctx.restore();
      break;
    }
    case "image": {
      const p = pic(it.src);
      if (p.ok) { ctx.imageSmoothingQuality = "high"; const c = it.crop; c ? ctx.drawImage(p.img, c[0] * p.img.naturalWidth, c[1] * p.img.naturalHeight, c[2] * p.img.naturalWidth, c[3] * p.img.naturalHeight, 0, 0, w, h) : ctx.drawImage(p.img, 0, 0, w, h); }
      else { ctx.fillStyle = "#E5E5EA"; ctx.fillRect(0, 0, w, h); if (p.bad) paint(ctx, "画像を読めません", {}, Math.min(16, w / 9), { x: 0, y: 0, w, h }, "#6E6E73", zoom); }
      break;
    }
    case "emoji": ctx.font = `${Math.min(w, h) * .82}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#1D1D1F"; ctx.fillText(it.ch, w / 2, h * .54); break;
    case "card": drawCard(ctx, it, zoom, editing); break;
    case "table": {
      const g = tableGeo(it);
      ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, w, h);
      if (it.head !== 0) { ctx.fillStyle = it.color || "#E9F2FF"; ctx.fillRect(0, 0, w, g.rows[0].h); }
      ctx.beginPath();
      for (const c of g.cols.slice(1)) { ctx.moveTo(c.x, 0); ctx.lineTo(c.x, h); }
      for (const r of g.rows.slice(1)) { ctx.moveTo(0, r.y); ctx.lineTo(w, r.y); }
      stroke(ctx, "#D1D1D6", 1); ctx.stroke(); stroke(ctx, "#AEAEB2", 1.2); ctx.strokeRect(0, 0, w, h);
      for (const k in it.cells || {}) if (!(editing && env.cell === k)) { const b = textBox(it, k); if (b) paint(ctx, b.text, b.st, b.fs, b, b.color, zoom); }
      break;
    }
    case "mind": drawMind(ctx, it, env); break;
  }
  if (!editing && it.type !== "card" && it.type !== "table") { const b = textBox(it); if (b) paint(ctx, b.text, b.st, b.fs, b, b.color, zoom); }
  ctx.globalAlpha = 1;
  if (it.link) {
    const s = 20 / Math.max(zoom, .5), x = w - s * .6, y = -s * .4;
    ctx.fillStyle = "#007AFF"; ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s / 2, 0, 7); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = s * .09; ctx.lineCap = ctx.lineJoin = "round"; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(x + s * .35, y + s * .65); ctx.lineTo(x + s * .65, y + s * .35); ctx.moveTo(x + s * .4, y + s * .34); ctx.lineTo(x + s * .66, y + s * .34); ctx.lineTo(x + s * .66, y + s * .6); ctx.stroke();
  }
  for (const r of reactions(it)) {
    ctx.fillStyle = r.who.includes(env.uid) ? "#D9EBFF" : "#FFFFFF"; ctx.strokeStyle = r.who.includes(env.uid) ? "#007AFF" : "#C7C7CC"; ctx.lineWidth = 1; ctx.setLineDash([]);
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill(); ctx.stroke();
    ctx.font = `14px "Segoe UI Emoji","Apple Color Emoji",sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#1D1D1F"; ctx.fillText(r.ch, r.x + 14, r.y + 13);
    ctx.font = `600 12px ${FONTS.g}`; ctx.fillText(r.who.length, r.x + 32, r.y + 12.5);
  }
  if (!env.plain && hasWhy(it, zoom)) {
    const { x, y, w, h, k } = whyBox(it, zoom), on = env.why === it.id, cx = x + w / 2, cy = y + h / 2, d = (on ? -3 : 3) * k;
    if (it.type === "image") { ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.beginPath(); ctx.arc(cx, cy, 9 * k, 0, 7); ctx.fill(); }  // 写真の上でも見えるように
    ctx.save(); ctx.globalAlpha *= on ? 1 : .6; ctx.strokeStyle = it.type === "image" ? "#1D1D1F" : inkOn(it.type === "sticky" ? it.color : it.fill || it.bg) || "#1D1D1F"; ctx.lineWidth = 2 * k; ctx.lineCap = ctx.lineJoin = "round"; ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(cx - 6 * k, cy - d); ctx.lineTo(cx, cy + d); ctx.lineTo(cx + 6 * k, cy - d); ctx.stroke(); ctx.restore();
  }
  if (!env.plain && hasRefs(it, zoom)) {
    const { x, y, w, h, k } = refsBox(it, zoom);
    ctx.save(); ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.fillStyle = "#FFFFFF"; ctx.strokeStyle = "#C7C7CC"; ctx.lineWidth = k; ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill(); ctx.stroke();
    ctx.font = `600 ${12.5 * k}px ${FONTS.g}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#0060DF"; ctx.fillText(count(it), x + w - 13 * k, y + h * .54);
    ctx.translate(x + 7 * k, y + 3.4 * k); ctx.scale(.76 * k, .76 * k); ctx.strokeStyle = "#0060DF"; ctx.lineWidth = 1.7; ctx.lineCap = ctx.lineJoin = "round"; ctx.stroke(BOOK); ctx.restore();
  }
  if (env.vote && VOTABLE.has(it.type)) {
    const n = votesOf(it, env.vote.id, env.vote.on ? env.uid : null);
    if (n) {
      const s = 28 / Math.max(zoom, .4);
      ctx.fillStyle = env.vote.on ? "#007AFF" : "#1D1D1F"; ctx.beginPath(); ctx.roundRect(w - s * .7, -s * .4, s * (n > 9 ? 1.4 : 1), s, s / 2); ctx.fill();
      ctx.font = `700 ${s * .5}px ${FONTS.g}`; ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(n, w - s * .7 + s * (n > 9 ? .7 : .5), -s * .4 + s * .53);
    }
  }
  ctx.restore();
}
function drawLine(ctx, it, env, editing) {
  const g = lineGeo(it, env.get), sw = it.sw || 2, color = it.color || "#1D1D1F", p = g.pts;
  ctx.save();
  stroke(ctx, color, sw, it.dash);
  trace(ctx, g); ctx.stroke();
  // 曲線は、端の少し手前から見た向きに印を付ける
  const back = (list, d) => { for (const v of list) if (Math.hypot(v.x - list[0].x, v.y - list[0].y) > d) return v; return list.at(-1); };
  cap(ctx, it.sa, p[0], back(p, g.curve ? 10 : .1), color, sw);
  cap(ctx, it.sb, p.at(-1), back([...p].reverse(), g.curve ? 10 : .1), color, sw);
  if (it.text && !editing) {
    const b = textBox(it, null, env.get);
    ctx.fillStyle = env.bg || "#F5F5F7"; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 5); ctx.fill();
    paint(ctx, it.text, b.st, b.fs, { x: b.x + b.pad, y: b.y, w: b.w - b.pad * 2 + .5, h: b.h }, b.color, env.zoom);
  }
  ctx.restore();
}
function drawCard(ctx, it, zoom, editing) {
  const { w, h } = it, g = cardGeo(it), [name, color] = STATUS[it.st || "todo"];
  if (zoom * w > 24) shadow(ctx, w, h, 14);
  ctx.fillStyle = "#FFFFFF"; ctx.beginPath(); ctx.roundRect(0, 0, w, h, 10); ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle = it.color || "#007AFF"; ctx.fillRect(0, 0, 5, h); ctx.restore();
  ctx.strokeStyle = "#E5E5EA"; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(0, 0, w, h, 10); ctx.stroke();
  if (!editing) paint(ctx, it.text || "題名", g.st, 15, g.title, it.text ? "#1D1D1F" : "#8E8E93", zoom);
  if (g.desc) paint(ctx, g.desc.text, g.sd, 13, { ...g.desc, free: true }, "#6E6E73", zoom);
  let x = 16;
  const chip = (text, ink, bg) => {
    const cw = flow(text, { b: 1 }, 11, Infinity).w + 16;
    if (x + cw > w - 8) return;
    ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(x, g.foot, cw, 22, 11); ctx.fill();
    paint(ctx, text, { b: 1 }, 11, { x, y: g.foot, w: cw, h: 22, free: true }, ink, zoom); x += cw + 6;
  };
  chip(name, "#fff", color === "#8E8E93" ? "#6E6E73" : color === "#007AFF" ? "#0071E3" : "#1B7F3D");
  if (it.due) { const late = it.st !== "done" && it.due < new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), [, m, d] = it.due.split("-"); chip(`${+m}/${+d}まで`, late ? "#C41E14" : "#3A3A3C", late ? "#FFE1DF" : "#F2F2F7"); }
  if (it.who) chip(it.who, "#3A3A3C", "#F2F2F7");
}
function drawMind(ctx, it, { get, zoom }) {
  const { w, h, lv = 0, bc } = it, s = levelOf(lv), up = it.up && get(it.up);
  if (up) {
    const lw = lv === 1 ? 3 : 2, x0 = (it.dir > 0 ? up.x + up.w : up.x) - it.x, y0 = up.y + (up.lv >= 2 ? up.h : up.h / 2) - it.y, x1 = it.dir > 0 ? 0 : w, y1 = lv >= 2 ? h : h / 2, m = (x0 + x1) / 2;
    stroke(ctx, bc, lw); ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(m, y0, m, y1, x1, y1);
    if (lv >= 2) ctx.lineTo(it.dir > 0 ? w : 0, h);
    ctx.stroke();
  }
  if (lv === 0) { ctx.fillStyle = bc; ctx.beginPath(); ctx.roundRect(0, 0, w, h, Math.min(h / 2, 24)); ctx.fill(); }
  else if (lv === 1) { ctx.fillStyle = "#FFFFFF"; ctx.beginPath(); ctx.roundRect(0, 0, w, h, 10); ctx.fill(); stroke(ctx, bc, 2); ctx.stroke(); }
  if (it.fold && it.many) {
    const x = it.dir < 0 ? -14 : w + 14, y = lv >= 2 ? h : h / 2;
    ctx.fillStyle = bc; ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fill();
    paint(ctx, String(it.many), { b: 1 }, 12, { x: x - 10, y: y - 10, w: 20, h: 20, free: true }, "#fff", zoom);
  }
}
export function pinBox(it, get, zoom) {
  const on = it.on && get(it.on), s = 32 / zoom;
  let x = it.x, y = it.y;
  if (on && on.w) { const p = spin(on.x + (it.u ?? 1) * on.w, on.y + (it.v ?? 0) * on.h, on.x + on.w / 2, on.y + on.h / 2, on.r); x = p.x; y = p.y; }
  return { x, y: y - s, w: s, h: s, px: x, py: y };
}
function drawPin(ctx, it, { get, zoom, showDone, sel }) {
  if (it.done && !showDone && !sel?.has(it.id)) return;
  const b = pinBox(it, get, zoom), s = b.w, msgs = Object.values(it.msgs || {}).sort((a, c) => a.at - c.at), first = msgs[0];
  ctx.save(); ctx.translate(b.x, b.y);
  ctx.globalAlpha = it.done ? .55 : 1;
  ctx.fillStyle = first?.color || "#007AFF"; ctx.strokeStyle = "#fff"; ctx.lineWidth = s * .07;
  ctx.beginPath(); ctx.roundRect(0, 0, s, s, [s / 2, s / 2, s / 2, s * .08]); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#fff"; ctx.font = `700 ${s * .42}px ${FONTS.g}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(it.done ? "✓" : [...(first?.name || "?")][0], s / 2, s * .54);
  if (msgs.length > 1) { ctx.fillStyle = "#1D1D1F"; ctx.beginPath(); ctx.arc(s, 0, s * .27, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#fff"; ctx.font = `700 ${s * .3}px ${FONTS.g}`; ctx.fillText(msgs.length, s, s * .02); }
  ctx.restore();
}
