// 文字組み。幅に合わせて折り返し、箱に収まる大きさを探す。
export const FONTS = {
  g: '"Hiragino Sans","Noto Sans JP","Yu Gothic UI",sans-serif',
  m: '"Hiragino Mincho ProN","Noto Serif JP","Yu Mincho",serif',
  r: '"Hiragino Maru Gothic ProN","HG丸ｺﾞｼｯｸM-PRO","BIZ UDPGothic","Noto Sans JP",sans-serif',
  c: '"SF Mono","Cascadia Mono","Consolas","BIZ UDGothic",monospace',
};
export const FONT_NAMES = { g: "ゴシック", m: "明朝", r: "丸ゴシック", c: "等幅" };
export const LH = 1.4;
const cx = document.createElement("canvas").getContext("2d");
const seg = new Intl.Segmenter("ja", { granularity: "grapheme" });
const NO_START = new Set("、。，．,.!?！？:;：；)）]］}｝」』】〉》〕”’ー〜ぁぃぅぇぉっゃゅょァィゥェォッャュョ々…・%％");
const NO_END = new Set("(（[［{｛「『【〈《〔“‘");

export const cssFont = (st, size) => `${st.i ? "italic " : ""}${st.b ? 700 : 400} ${size}px ${FONTS[st.font] || FONTS.g}`;
const styleKey = st => `${st.i ? 1 : 0}${st.b ? 1 : 0}${st.font || "g"}`;

let widths = new Map(), metrics = new Map(), flows = new Map(), fits = new Map();
document.fonts?.addEventListener("loadingdone", () => { widths = new Map(); metrics = new Map(); flows = new Map(); fits = new Map(); });

function wide(tok, st) {  // 100px のときの幅
  const k = styleKey(st);
  let m = widths.get(k);
  if (!m) widths.set(k, m = new Map());
  let w = m.get(tok);
  if (w === undefined) { cx.font = cssFont(st, 100); m.set(tok, w = cx.measureText(tok).width); }
  return w;
}
export function ascent(st) {  // CSS と同じ位置に置くための、行の中での基準線
  const k = styleKey(st);
  let a = metrics.get(k);
  if (a === undefined) {
    cx.font = cssFont(st, 100);
    const m = cx.measureText("あA");
    metrics.set(k, a = (LH * 100 - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 200 + m.fontBoundingBoxAscent / 100);
  }
  return a;
}
function tokens(s) {
  const out = [];
  let w = "";
  for (const { segment: g } of seg.segment(s)) {
    if (/^[!-~\u00A1-\u024F]$/.test(g)) w += g;
    else { if (w) { out.push(w); w = ""; } out.push(g); }
  }
  if (w) out.push(w);
  return out;
}
/** 折り返した行。width が Infinity なら改行だけで分ける。 */
export function flow(text, st, fs, width) {
  const key = `${styleKey(st)}|${fs}|${width === Infinity ? "" : width.toFixed(1)}|${text}`;
  let r = flows.get(key);
  if (r) return r;
  const lim = width / fs * 100 + .5, lines = [];
  for (const para of text.split("\n")) {
    if (lim === Infinity) { let w = 0; for (const t of tokens(para)) w += wide(t, st); lines.push({ s: para, w: w * fs / 100 }); continue; }
    let cur = [], w = 0;
    const push = () => { while (cur.at(-1) === " ") w -= wide(cur.pop(), st); lines.push({ s: cur.join(""), w: w * fs / 100 }); };
    const queue = tokens(para);
    for (let i = 0; i < queue.length; i++) {
      const t = queue[i], tw = wide(t, st);
      if (w + tw <= lim || !cur.length && tw <= lim) { cur.push(t); w += tw; continue; }
      if (tw > lim && t.length > 1) {  // 1行より長い英単語や番地は、途中で切る
        queue.splice(i, 1, ...[...seg.segment(t)].map(x => x.segment)); i--; continue;
      }
      if (!cur.length) { cur.push(t); w += tw; continue; }
      if (t === " ") continue;
      const carry = [];  // 行の頭に置けない字は、前の字も連れて次の行へ
      if (NO_START.has(t)) while (cur.length > 1 && carry.length < 3) { const c = cur.pop(); w -= wide(c, st); carry.unshift(c); if (!NO_START.has(c)) break; }
      while (cur.length > 1 && NO_END.has(cur.at(-1))) { const c = cur.pop(); w -= wide(c, st); carry.unshift(c); }
      push();
      cur = [...carry, t]; w = cur.reduce((a, c) => a + wide(c, st), 0);
    }
    push();
  }
  r = { lines, w: Math.max(0, ...lines.map(l => l.w)), h: lines.length * fs * LH };
  if (flows.size > 6000) flows.clear();
  flows.set(key, r);
  return r;
}
const SIZES = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 44, 48, 56, 64, 72, 88, 104, 128, 160, 200];
/** 箱に収まる、いちばん大きな文字の大きさ。 */
export function fit(text, st, w, hgt, max) {
  if (!text) return max;
  const key = `${styleKey(st)}|${w.toFixed(1)}|${hgt.toFixed(1)}|${max.toFixed(1)}|${text}`;
  let r = fits.get(key);
  if (r) return r;
  const longest = Math.max(...text.split(/\s+/).map(t => /^[!-~]+$/.test(t) && t.length < 16 ? wide(t, st) : 0));  // 短い英単語は切らない
  const ok = fs => longest * fs / 100 <= w && flow(text, st, fs, w).h <= hgt + .5;
  const sizes = [...SIZES.filter(s => s < max), max];
  let a = 0, b = sizes.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; ok(sizes[m]) ? a = m : b = m - 1; }
  if (fits.size > 6000) fits.clear();
  fits.set(key, r = sizes[a]);
  return r;
}
/** 箱の中に文字を描く。小さすぎて読めないときは、行の形だけを薄く描く。 */
export function paint(ctx, text, st, fs, box, color, zoom) {
  if (!text) return;
  const { x, y, w, h } = box, al = st.al || "c", va = st.va || "m";
  const f = flow(text, st, fs, box.free ? Infinity : w), lh = fs * LH;
  let top = va === "t" ? y : va === "b" ? y + h - f.h : y + (h - f.h) / 2;
  if (f.h > h && va === "m") top = y;
  ctx.fillStyle = color;
  const px = fs * zoom;
  if (px < 4) {
    if (px < .8) return;
    ctx.globalAlpha *= .35;
    f.lines.forEach((l, i) => { if (l.w) ctx.fillRect(al === "l" ? x : al === "r" ? x + w - l.w : x + (w - l.w) / 2, top + i * lh + fs * .35, l.w, fs * .6); });
    ctx.globalAlpha /= .35;
    return;
  }
  ctx.font = cssFont(st, fs);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const base = ascent(st) * fs;
  f.lines.forEach((l, i) => {
    const lx = al === "l" ? x : al === "r" ? x + w - l.w : x + (w - l.w) / 2, ly = top + i * lh + base;
    ctx.fillText(l.s, lx, ly);
    if (st.u) ctx.fillRect(lx, ly + fs * .12, l.w, Math.max(fs * .06, .6 / zoom));
    if (st.s) ctx.fillRect(lx, ly - fs * .32, l.w, Math.max(fs * .06, .6 / zoom));
  });
}
