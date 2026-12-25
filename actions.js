// 部品への操作。ボタン・キー・右クリックのどこから呼んでも同じ動きをする。
import { clamp, cut, toast, uid } from "./util.js";
import { sized } from "./boxes.js";
import { clean, loosen } from "./store.js";
import { descendants, rootOf } from "./mind.js";
import { lineGeo, mid, spin } from "./route.js";
import { inkOn } from "./shapes.js";
import { BG, box, cam, cross, dirty, frameAt, holds, selected, store, toWorld, ui, union, viewBox } from "./view.js";
import * as edit from "./edit.js";
import { board, upload, url } from "./net.js";

export const me = { name: localStorage.name || "", uid: localStorage.uid ||= uid(), color: "#007AFF" };
export { board };
export const pointer = { x: innerWidth / 2, y: innerHeight / 2 };
const watchers = new Set();
export const onSelect = f => watchers.add(f);

export function select(ids, add = false) {
  if (!add) ui.sel.clear();
  for (const id of [ids].flat()) if (store.get(id)) ui.sel.add(id);
  picked();
}
export function picked() { dirty(2); edit.arm(); for (const f of watchers) f(); }
/** 同じグループの部品も一緒に。 */
export const mates = it => it.g ? [...store.items.values()].filter(i => i.g === it.g).map(i => i.id) : [it.id];

/** 新しい部品を作り、番号を返す。 */
export function add(props, { sel = true } = {}) {
  const id = uid(), it = { z: store.top(), by: me.name, ...props };
  Object.assign(it, sized({ id, ...it }));
  store.change([[id, { $new: 1, ...it }]]);
  if (sel) select(id);
  return id;
}
export const middle = () => { const v = viewBox(); return { x: v.x + v.w / 2, y: v.y + v.h / 2 }; };
/** 前に選んだ色や太さを、次に作るときも使う。 */
export const last = JSON.parse(localStorage.last || "{}");
export const recall = (type, d) => ({ ...d, ...last[type] });
export const remember = (type, d) => { last[type] = { ...last[type], ...d }; localStorage.last = JSON.stringify(last); };

export const contents = f => [...store.items.values()].filter(i => {
  if (i.id === f.id || i.type === "meta" || i.type === "comment" || i.hid) return false;
  const b = box(i);
  return i.type === "frame" ? holds(f, b) : cross({ x: b.x + b.w / 2, y: b.y + b.h / 2, w: 0, h: 0 }, f);
}).map(i => i.id);
export function withContents(ids) {
  const out = new Set(ids);
  for (const id of ids) {
    const it = store.get(id);
    if (it?.type === "frame") for (const c of contents(it)) out.add(c);
    if (it?.type === "mind") for (const c of descendants(store.items, id)) out.add(c);
  }
  return [...out];
}

// ---- 消す・増やす ----
export function remove(ids = [...ui.sel]) {
  const locked = ids.filter(id => store.get(id)?.locked);
  if (locked.length) toast("固定した部品は消えません。右クリックから固定を外せます。");
  const gone = new Set(ids.filter(id => !store.get(id)?.locked).flatMap(id => store.get(id)?.type === "mind" ? [id, ...descendants(store.items, id)] : [id]));
  if (!gone.size) return;
  store.change([...loosen(gone, store.items), ...[...gone].map(id => [id, null])]);
  for (const id of gone) ui.sel.delete(id);
  picked();
}
const STRIP = ["votes", "reacts", "id"];
/** 部品の並びを、番号とつながりを付け直して作る。 */
function clone(list, dx, dy) {
  const ids = new Map(list.map(i => [i.id, uid()])), groups = new Map(), ops = [];
  let z = store.top();
  for (const src of [...list].sort((a, b) => (a.z || 0) - (b.z || 0))) {
    const it = structuredClone(clean(src));
    for (const k of STRIP) delete it[k];
    if (it.g) it.g = groups.get(it.g) || groups.set(it.g, uid()).get(it.g);
    if (it.type === "line") for (const e of ["a", "b"]) {
      const to = it[e]?.id;
      if (to && ids.has(to)) it[e] = { ...it[e], id: ids.get(to) };
      else if (to || it[e]?.x != null) it[e] = { x: (it[e].x || 0) + dx, y: (it[e].y || 0) + dy };
    }
    if (it.type === "mind" && it.up) { if (ids.has(it.up)) it.up = ids.get(it.up); else if (!store.get(it.up)) { delete it.up; it.x = src.x; it.y = src.y; } else it.ord = (it.ord || 0) + .5; }
    if (it.x != null) { it.x += dx; it.y += dy; }
    it.z = z++; it.by = me.name || it.by;
    ops.push([ids.get(src.id), { $new: 1, ...it }]);
  }
  store.change(ops);
  return list.map(i => ids.get(i.id));
}
/** 線の、相手に付いていない端の場所も含めた写し。 */
const solid = it => {
  if (it.type !== "line") return it;
  const g = lineGeo(it, store.get);
  return { ...it, a: { ...it.a, x: g.p.x, y: g.p.y }, b: { ...it.b, x: g.q.x, y: g.q.y } };
};
const copyable = ids => withContents(ids).map(store.get).filter(i => i && i.type !== "comment").map(solid);
export function duplicate(dx = 24, dy = 24, ids = [...ui.sel]) {
  const list = copyable(ids);
  if (!list.length) return [];
  const news = clone(list, dx, dy);
  select(news.filter((_, i) => ids.includes(list[i].id)));
  return news;
}
const MARK = "whiteboard-items:";
export function copyTo(e) {
  const list = copyable([...ui.sel]);
  if (!list.length) return false;
  const text = list.map(i => i.type === "table" ? i.rows.map(r => i.cols.map(c => i.cells?.[`${r.i}:${c.i}`] || "").join("\t")).join("\n") : i.type === "frame" ? "" : i.text || "").filter(Boolean).join("\n");
  const bytes = new TextEncoder().encode(JSON.stringify({ board, items: list }));
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  e.clipboardData.setData("text/plain", text || " ");
  e.clipboardData.setData("text/html", `<span data-items="${MARK}${btoa(bin)}"></span>`);
  e.preventDefault();
  return true;
}
async function pasteItems(raw, at) {
  let d;
  try { d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw), c => c.charCodeAt(0)))); } catch { return; }
  const list = (d.items || []).filter(i => i && typeof i.type === "string" && i.id);
  if (!list.length) return;
  if (d.board !== board) for (const i of list) if (i.type === "image" && /^\/f\//.test(i.src)) {  // 別のボードの画像は、こちらにも置く
    try { i.src = (await upload(await (await fetch(await url(i.src))).blob())).src; } catch { toast("画像の一部を貼り付けられませんでした。", { warn: 1 }); }
  }
  const b = union(list.filter(i => i.type !== "line").map(i => ({ x: i.x || 0, y: i.y || 0, w: i.w || 0, h: i.h || 0 })).concat(list.filter(i => i.type === "line").flatMap(i => [{ ...i.a, w: 0, h: 0 }, { ...i.b, w: 0, h: 0 }].filter(p => p.x != null))));
  const news = clone(list.map(i => i.type === "mind" && i.up && !list.some(o => o.id === i.up) ? { ...i, up: null } : i), at.x - b.x - b.w / 2, at.y - b.y - b.h / 2);
  select(news);
}
export async function paste(e) {
  const c = e.clipboardData, at = inside(pointer) ? toWorld(pointer.x, pointer.y) : middle();
  const html = c.getData("text/html"), m = html.match(/data-items="whiteboard-items:([A-Za-z0-9+/=]+)"/);
  e.preventDefault();
  if (m) return pasteItems(m[1], at);
  const files = [...c.files].filter(f => f.type.startsWith("image/"));
  if (files.length) return addImages(files, at);
  const text = c.getData("text/plain").replace(/\r\n?/g, "\n").trim();
  if (!text) return;
  const lines = text.split("\n").filter(l => l.trim());
  if (lines.length > 1 && lines.every(l => l.includes("\t")) || /<table/i.test(html) && text.includes("\t")) return addTable(text.split("\n").map(l => l.split("\t")), at);
  if (/^https?:\/\/\S+$/.test(text)) return add({ type: "card", x: at.x - 140, y: at.y - 40, w: 280, h: 90, text: new URL(text).hostname, desc: text, link: text, color: "#8E8E93" });
  const w = Math.min(520, Math.max(160, Math.max(...lines.map(l => l.length)) * 20));
  const id = add({ type: "text", x: at.x - w / 2, y: at.y - 20, w, h: 30, fs: 20, auto: text.length < 24 && lines.length === 1 ? 1 : 0, text });
  if (lines.length > 1) toast(`${lines.length}行の文字を貼りました。`, { action: "1行ずつ付箋にする", ms: 9000, run() { if (store.get(id)) { store.begin(); if (lines.length <= MANY) store.change([...loosen(new Set([id]), store.items), [id, null]]); notes(lines, at); store.commit(); } } });
}
const inside = p => p.x > 0 && p.y > 0 && p.x < innerWidth && p.y < innerHeight;

const MANY = 300;  // 一度に作る付箋の数
/** 付箋をまとめて、格子に並べて作る。 */
export function notes(texts, at, { color, cols } = {}) {
  const all = texts.map(t => t.trim()).filter(Boolean), list = all.slice(0, MANY), s = 200, g = 20, n = cols || Math.ceil(Math.sqrt(list.length * 1.4));
  const c = color || recall("sticky", { color: "#FFE680" }).color, rows = Math.ceil(list.length / n), z = store.top();
  const ids = list.map(() => uid()), x0 = at.x - (n * (s + g) - g) / 2, y0 = at.y - (rows * (s + g) - g) / 2;
  store.change(list.map((text, i) => [ids[i], { $new: 1, type: "sticky", x: x0 + (i % n) * (s + g), y: y0 + Math.floor(i / n) * (s + g), w: s, h: s, z: z + i, color: c, text, by: me.name }]));
  select(ids);
  if (all.length > MANY) toast(`付箋は一度に${MANY}枚までです。残りの${all.length - MANY}行は、付箋になっていません。`, { warn: 1, ms: 12000 });
  return ids;
}
export function addTable(data, at) {
  const wide = data.reduce((a, r) => Math.max(a, r.length), 0), nc = Math.min(30, wide), nr = Math.min(200, data.length);
  if (wide > nc || data.length > nr) toast(`表は200行・30列までです。${[data.length > nr && `${data.length - nr}行`, wide > nc && `${wide - nc}列`].filter(Boolean).join("と")}は入りませんでした。`, { warn: 1, ms: 12000 });
  const cols = Array.from({ length: nc }, () => ({ i: uid().slice(0, 5), w: 150 })), rows = Array.from({ length: nr }, () => ({ i: uid().slice(0, 5), h: 44 })), cells = {};
  rows.forEach((r, y) => cols.forEach((c, x) => { const v = (data[y][x] || "").trim(); if (v) cells[`${r.i}:${c.i}`] = cut(v, 2000); }));
  return add({ type: "table", x: at.x - nc * 75, y: at.y - nr * 22, w: nc * 150, h: nr * 44, cols, rows, cells, head: 1 });
}
export async function addImages(files, at) {
  const ids = [];
  let x = at.x;
  if (files.length > 40) toast(`画像は一度に40枚までです。残りの${files.length - 40}枚は入れていません。`, { warn: 1, ms: 12000 });
  for (const f of files.slice(0, 40)) {
    try {
      const bmp = await createImageBitmap(f).catch(() => null);
      let blob = f, w = bmp?.width, hh = bmp?.height;
      if (bmp && Math.max(w, hh) > 4096) {  // 大きすぎる写真は、画面に十分な大きさまで縮める
        const k = 4096 / Math.max(w, hh), c = new OffscreenCanvas(Math.round(w * k), Math.round(hh * k));
        c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height); blob = await c.convertToBlob({ type: "image/webp", quality: .9 }); w = c.width; hh = c.height;
      }
      const { src } = await upload(blob);
      if (!w) { const im = new Image(); im.src = await url(src); await im.decode().catch(() => {}); w = im.naturalWidth || 400; hh = im.naturalHeight || 300; }
      const k = Math.min(1, 480 / Math.max(w, hh)), W = w * k, H = hh * k;
      if (!ids.length) x = at.x - W / 2;
      ids.push(add({ type: "image", x, y: at.y - H / 2, w: W, h: H, src, nw: w, nh: hh }, { sel: false }));
      x += W + 20;
    } catch (e) { toast(`${f.name || "画像"}：${e.message}`, { warn: 1 }); }
  }
  if (ids.length) select(ids);
}

// ---- 形をそろえる ----
const solo = () => selected().filter(i => !i.locked && !(i.type === "mind" && i.up) && i.type !== "comment" && i.type !== "line");
const shift = (it, dx, dy) => [it.id, { x: it.x + dx, y: it.y + dy }];
/** グループは1つのかたまりとして動かす。 */
function lumps() {
  const m = new Map();
  for (const i of solo()) { const k = i.g || i.id; (m.get(k) || m.set(k, []).get(k)).push(i); }
  return [...m.values()].map(list => ({ list: list.flatMap(i => i.type === "frame" ? [i, ...contents(i).map(store.get).filter(c => c.type !== "line" && !(c.type === "mind" && c.up))] : [i]), b: union(list.map(box)) }));
}
export function align(how) {
  const l = lumps(), b = union(l.map(o => o.b));
  if (l.length < 2) return;
  store.change(l.flatMap(o => {
    const dx = how === "l" ? b.x - o.b.x : how === "c" ? b.x + b.w / 2 - o.b.x - o.b.w / 2 : how === "r" ? b.x + b.w - o.b.x - o.b.w : 0;
    const dy = how === "t" ? b.y - o.b.y : how === "m" ? b.y + b.h / 2 - o.b.y - o.b.h / 2 : how === "b" ? b.y + b.h - o.b.y - o.b.h : 0;
    return o.list.map(i => shift(i, dx, dy));
  }));
}
export function distribute(ax) {
  const [p, s] = ax === "h" ? ["x", "w"] : ["y", "h"], l = lumps().sort((a, b) => a.b[p] - b.b[p]);
  if (l.length < 3) return;
  const a = l[0].b[p], z = l.at(-1).b[p] + l.at(-1).b[s], gap = (z - a - l.reduce((n, o) => n + o.b[s], 0)) / (l.length - 1);
  let at = a;
  store.change(l.flatMap(o => { const d = at - o.b[p]; at += o.b[s] + gap; return o.list.map(i => shift(i, ax === "h" ? d : 0, ax === "h" ? 0 : d)); }));
}
export function tidy() {
  const l = lumps();
  if (l.length < 2) return;
  const b = union(l.map(o => o.b)), cw = Math.max(...l.map(o => o.b.w)), ch = Math.max(...l.map(o => o.b.h)), g = 20;
  const n = clamp(Math.round(Math.sqrt(l.length * (b.w || 1) / (b.h || 1) * ch / cw)) || 1, 1, l.length);
  l.sort((p, q) => Math.round((p.b.y - q.b.y) / (ch * .6)) || p.b.x - q.b.x);
  store.change(l.flatMap((o, i) => o.list.map(it => shift(it, b.x + (i % n) * (cw + g) - o.b.x, b.y + Math.floor(i / n) * (ch + g) - o.b.y))));
}
export function order(where) {
  const list = selected().filter(i => !i.locked).sort((a, b) => (a.z || 0) - (b.z || 0));
  if (where === "front") { let z = store.top(); store.change(list.map(i => [i.id, { z: z++ }])); return; }
  if (where === "back") { let z = store.bottom() - list.length; store.change(list.map(i => [i.id, { z: z++ }])); return; }
  // 重なっている相手を1つだけ越える
  const ids = new Set(list.map(i => i.id)), area = union(list.map(box)), others = store.sorted.filter(i => !ids.has(i.id) && i.type !== "comment" && (i.type === "frame") === (list[0]?.type === "frame") && cross(box(i), area));
  const zs = others.map(i => i.z || 0), a = list[0]?.z || 0, c = list.at(-1)?.z || 0;
  if (where === "up") { const up = zs.filter(z => z > c).sort((x, y) => x - y); if (!up.length) return; const lo = up[0], hi = up[1] ?? lo + 1; store.change(list.map((i, n) => [i.id, { z: lo + (hi - lo) * (n + 1) / (list.length + 1) }])); }
  else { const dn = zs.filter(z => z < a).sort((x, y) => y - x); if (!dn.length) return; const hi = dn[0], lo = dn[1] ?? hi - 1; store.change(list.map((i, n) => [i.id, { z: lo + (hi - lo) * (n + 1) / (list.length + 1) }])); }
}
export function group() {
  const l = selected().filter(i => i.type !== "comment");
  if (l.length < 2) return;
  const g = uid();
  store.change(l.map(i => [i.id, { g }]));
  picked();
}
export function ungroup() { store.change(selected().filter(i => i.g).map(i => [i.id, { g: null }])); picked(); }
export function lock(on) { store.change(selected().map(i => [i.id, { locked: on ? 1 : null }])); picked(); }

/** 選んだ全部に同じ変更を当てる。合わせて大きさも直す。 */
export function patch(p, ok = () => true) {
  const list = selected().filter(i => !i.locked && ok(i));
  store.change(list.map(i => { const n = { ...i, ...p }; return [i.id, { ...p, ...sized(n) }]; }));
}
export const STYLED = new Set(["sticky", "shape", "text", "mind", "line", "card", "table"]);
export const toggleStyle = k => { const l = selected().filter(i => STYLED.has(i.type)), on = l.every(i => i[k] ?? (k === "b" && i.type === "mind" && i.lv === 0)); patch({ [k]: on ? 0 : 1 }, i => STYLED.has(i.type)); };

const LOOK = ["color", "fill", "stroke", "sw", "dash", "op", "fs", "b", "i", "u", "s", "font", "al", "va", "tc", "bg", "sa", "sb", "route"];
let brush = null;
export function copyLook() { const i = selected()[0]; if (!i) return; brush = { type: i.type }; for (const k of LOOK) brush[k] = i[k] ?? null; toast("見た目をコピーしました。Ctrl+Alt+V で貼り付けます。"); }
export function pasteLook() {
  if (!brush) return;
  const { type, ...b } = brush;
  store.change(selected().filter(i => !i.locked).map(i => {
    const p = {};
    for (const k in b) if (i.type === type || ["b", "i", "u", "s", "font", "al", "op", "tc"].includes(k)) p[k] = b[k];
    if (i.type !== type) { const c = b.color || b.fill; if (c && c !== "none") p[i.type === "shape" ? "fill" : "color"] = c; delete p.tc; }
    return [i.id, { ...p, ...sized({ ...i, ...p }) }];
  }));
}
/** 付箋・図形・カード・文字を、中の言葉を残したまま別の種類に変える。 */
export function convert(to) {
  store.change(selected().filter(i => !i.locked && ["sticky", "shape", "card", "text"].includes(i.type) && i.type !== to).map(i => {
    const keep = { x: i.x, y: i.y, z: i.z, g: i.g, by: i.by, text: i.text || "", link: i.link, tags: i.tags, why: i.why, refs: i.refs, ask: i.ask, r: i.r }, c = i.type === "shape" ? i.fill : i.type === "text" ? i.bg : i.color, col = c && c !== "none" ? c : null;
    const n = to === "sticky" ? { type: to, w: 200, h: 200, color: col || "#FFE680" } : to === "shape" ? { type: to, kind: "round", w: Math.max(i.w, 160), h: Math.max(Math.min(i.h, 200), 80), fill: col || "#FFFFFF", stroke: "#1D1D1F", sw: 2 }
      : to === "card" ? { type: to, w: 280, h: 90, color: col && inkOn(col) ? col : "#007AFF", st: "todo" } : { type: to, w: Math.max(i.w, 200), h: 30, fs: 20, auto: 0 };
    const it = { ...keep, ...n };
    for (const k in it) if (it[k] == null) delete it[k];
    return [i.id, { $new: 1, ...it, ...sized(it) }];
  }));
  picked();
}
export function frameAround() {
  const l = selected().filter(i => i.type !== "comment");
  if (!l.length) return;
  const b = union(l.map(box)), p = 40;
  const z = store.bottom();
  add({ type: "frame", title: "枠", x: b.x - p, y: b.y - p, w: b.w + p * 2, h: b.h + p * 2, z });
}
export function setLink(url) { patch({ link: url && /^https?:\/\//.test(url) ? url : url ? `https://${url}` : null }); }

// ---- マインドマップ ----
export function addNode(id, how) {
  const it = store.get(id);
  if (!it) return;
  const root = rootOf(store.items, it), child = how === "child" || !it.up, up = child ? it.id : it.up;
  const kin = [...store.items.values()].filter(i => i.type === "mind" && i.up === up);
  const p = { type: "mind", up, text: "", z: it.z };
  if (child) { p.ord = Math.max(0, ...kin.map(k => k.ord || 0)) + 1; if (it.id === root.id) p.side = kin.filter(k => k.side === -1).length < kin.filter(k => k.side !== -1).length && kin.length >= 3 ? -1 : 1; }
  else { const after = kin.filter(k => (k.ord || 0) > (it.ord || 0)).map(k => k.ord); p.ord = after.length ? ((it.ord || 0) + Math.min(...after)) / 2 : (it.ord || 0) + 1; if (it.side) p.side = it.side; }
  if (it.fold && child) store.change([[it.id, { fold: null }]]);
  const n = add(p);
  edit.begin(n);
}
export const newMind = at => { const id = add({ type: "mind", x: at.x - 70, y: at.y - 24, text: "" }); edit.begin(id); return id; };

// ---- つながった隣を作る ----
export function neighbor(id, side, at) {
  const it = store.get(id), { x: dx, y: dy } = { t: { x: 0, y: -1 }, b: { x: 0, y: 1 }, l: { x: -1, y: 0 }, r: { x: 1, y: 0 } }[side];
  const copy = structuredClone(clean(it)); for (const k of [...STRIP, "text", "g", "link", "tags", "why", "refs", "ask", "locked", "r"]) delete copy[k];
  const gap = 90, base = ["image", "table", "emoji", "card", "text"].includes(it.type) ? { type: "shape", kind: "round", w: 180, h: 100, fill: "#FFFFFF", stroke: "#1D1D1F", sw: 2 } : copy;
  const c = mid(it), hw = base.w / 2, hh = base.h / 2;
  let x = at ? at.x - hw + dx * hw : c.x + dx * (it.w / 2 + gap + hw) - hw, y = at ? at.y - hh + dy * hh : c.y + dy * (it.h / 2 + gap + hh) - hh;
  if (!at) for (let n = 0; n < 20 && store.sorted.some(o => !["line", "frame", "pen"].includes(o.type) && cross(box(o), { x: x + 2, y: y + 2, w: base.w - 4, h: base.h - 4 })); n++) dx ? y += base.h + 24 : x += base.w + 24;
  store.begin();
  const n = uid(), l = uid(), z = store.top(), L = recall("line", { route: "elbow", color: "#1D1D1F", sw: 2, sb: "arrow" });
  store.change([[n, { $new: 1, ...base, x, y, z, by: me.name }], [l, { $new: 1, type: "line", ...L, a: { id }, b: { id: n }, z: z + 1 }]]);
  store.commit();
  select(n);
  return n;
}
export function vote(it, d) {
  const v = ui.vote;
  if (!v?.on) return;
  const k = `votes/${v.id}:${me.uid}`, mine = it.votes?.[`${v.id}:${me.uid}`] || 0;
  let used = 0;
  for (const o of store.items.values()) used += o.votes?.[`${v.id}:${me.uid}`] || 0;
  if (d > 0 && used >= v.per) return toast(`持っている${v.per}票を、全部使いました。`);
  if (mine + d < 0) return;
  store.change([[it.id, { [k]: mine + d || null }]], { history: false });
}
export const usedVotes = () => { let n = 0; if (ui.vote) for (const o of store.items.values()) n += o.votes?.[`${ui.vote.id}:${me.uid}`] || 0; return n; };
export function react(it, ch) { const k = `${ch}:${me.uid}`; store.change([[it.id, { [`reacts/${k}`]: it.reacts?.[k] ? null : 1 }]], { history: false }); }
export { BG, cam, frameAt, spin };
