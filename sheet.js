// 会議のまとめ・図・道のり・ひな形で共通に使う、部品の並べ方の土台。文字の幅を測りながら、はみ出さない大きさと折り返しを決める。
import { sized, textBox } from "./boxes.js";
import { flow } from "./text.js";
import { uid } from "./util.js";

// きまった・まだ・先に決めること・AIの提案
export const OK = "#B4D9FF", YET = "#FFE680", FIRST = "#FFB5B0", PLAN = "#D8C8FF", DIM = "#6E6E73", INK = "#1D1D1F", RULE = "#D1D1D6";
export const W = 240, H = 160, G = 16, P = 28, IN = W * 3 + G * 2, FW = IN + P * 2;
export const cx = i => P + i * (W + G);

// ---- 折り返し ----
const words = new Intl.Segmenter("ja", { granularity: "word" });
const TAIL = new Set("は が を に で と も の へ や か から まで より など だけ ほど くらい ぐらい です ます でし まし た て だ な し する した して すれ さ せ れ られ れる られる せる ない なく なら ので のに けど たり たら ば う よう いる いた いて いく ある あっ ん ず ね よ こと もの ところ ため とき そう たい".split(" "));
const [KANA, SHUT, STOP] = [/^[ぁ-んー]/, /^[、。，．・：；！？!?,.:;)）\]」』】〕…%％〜ー々]/, /[、。，．！？：」』）)]$/];
/** この言葉の前で改行したときの、読みにくさ。 */
function seam(a, b) {
  if (SHUT.test(b) || /[（(「『【〔]$/.test(a)) return 50;
  if (STOP.test(a)) return -.12;
  if (TAIL.has(b)) return 3;
  if (/[ぁ-ん]$/.test(a)) return KANA.test(b) ? .25 : 0;
  return KANA.test(b) ? 2 : .7;  // 漢字やカタカナの続きは、1つの言葉かもしれない
}
/** 意味の切れ目で改行した文。行数を少なく、行の長さをなるべくそろえる。 */
export function phrase(text, st, fs, width) {
  return text.split("\n").map(line => {
    if (flow(line, st, fs, Infinity).w <= width) return line;
    const t = [...words.segment(line)].map(x => x.segment), n = t.length, size = t.map(x => flow(x, st, fs, Infinity).w), best = [[0, 0]];
    for (let j = 1; j <= n; j++) {
      let w = 0; best[j] = [Infinity, 0];
      for (let i = j - 1; i >= 0; i--) {
        w += size[i]; if (w > width && i < j - 1) break;
        const slack = Math.max(0, 1 - w / width), c = best[i][0] + 1 + slack * slack * (j === n ? .3 : 1) + (j < n ? seam(t[j - 1], t[j]) : 0);
        if (c < best[j][0]) best[j] = [c, i];
      }
    }
    const cuts = []; for (let j = n; j > 0; j = best[j][1]) cuts.unshift(t.slice(best[j][1], j).join(""));
    return cuts.join("\n");
  }).join("\n");
}

// ---- 部品 ----
export function sheet() {
  const out = [];
  const put = (type, p) => { const it = { id: uid(), type, ...p }; Object.assign(it, sized(it)); out.push(it); return it; };
  const text = (t, x, y, fs, p = {}, w = 0) => put("text", { text: w ? phrase(t, { b: p.b }, fs, w) : t, x, y, w: 10, h: 10, fs, auto: 1, ...p });
  const shape = (kind, x, y, w, h, fill, p = {}) => put("shape", { kind, text: "", x, y, w, h, fill, stroke: "none", sw: 0, fs: 4, ...p });
  const why = l => l?.length ? { why: l.join("\n") } : {};
  /** 付箋。決まった大きさに収まるまで、文字を少しずつ小さくする。 */
  const note = (n, color, x, y, w = W, h = H) => {
    const top = w < W ? 17 : 19, it = { type: "sticky", x, y, w, h, color, ...(n.tag ? { tags: [n.tag] } : {}), ...(n.ask ? { ask: n.ask } : {}), ...why(n.why) }, b = textBox({ ...it, text: "", fs: top }), room = b.h - (n.why?.length ? h < H ? 20 : 6 : 0);  // 低い付箋では、下の行が経緯の矢印に重ならないようにする
    let fs = top, t;
    for (; ; fs--) { t = phrase(n.t, b.st, fs, b.w); if (fs <= 12 || flow(t, b.st, fs, b.w).h <= room) break; }
    return put("sticky", { ...it, text: t, fs });
  };
  /** 表。列の幅は、中身の長さに合わせて分ける。 */
  const table = (rows, x, y, w, fs, ws) => {
    const long = (t, b) => Math.max(...t.split("\n").map(l => flow(l, { b }, fs, Infinity).w)) + 24;
    if (!ws) {
      const want = rows[0].map((_, j) => Math.min(340, Math.max(96, ...rows.map((r, i) => long(r[j] || "", !i))))), sum = want.reduce((a, b) => a + b, 0), low = 108;
      ws = sum <= w ? want.map(v => v * w / sum) : want.map(v => Math.min(v, low) + Math.max(0, v - low) * (w - want.reduce((a, b) => a + Math.min(b, low), 0)) / want.reduce((a, b) => a + Math.max(0, b - low), 0));
      ws = ws.map(Math.floor); ws[ws.length - 1] += w - ws.reduce((a, b) => a + b, 0);
    }
    const cells = {}; rows.forEach((r, i) => r.forEach((t, j) => { if (t) cells[`r${i}:c${j}`] = phrase(t, { b: !i }, fs, ws[j] - 22); }));
    return put("table", { x, y, w: 10, h: 10, cols: ws.map((v, i) => ({ i: `c${i}`, w: v })), rows: rows.map((_, i) => ({ i: `r${i}`, h: 44 })), cells, fs, color: "#F2F6FB" });
  };
  return { out, put, text, shape, note, table, why };
}
/** 枠を1つ作る。fill は中身を置き、使った高さを返す。左上は 0,0。 */
export function block(title, fill, bg = "#FFFFFF", ask = "") {
  const s = sheet(), f = s.put("frame", { title, x: 0, y: 0, w: FW, h: 100, fill: bg });
  const head = s.text(title.replace(" ", "　"), P, 24, 27, { b: 1, ...(ask ? { ask } : {}) }, ask ? IN - 60 : IN);
  f.h = fill(s, 24 + head.h + 18) + P;
  return { items: s.out, h: f.h };
}
