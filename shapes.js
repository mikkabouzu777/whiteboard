// 図形の形と、色。
export const KINDS = [
  ["rect", "四角"], ["round", "角丸"], ["ellipse", "丸"], ["pill", "カプセル"], ["diamond", "ひし形"], ["triangle", "三角"],
  ["para", "平行四辺形"], ["trap", "台形"], ["hex", "六角形"], ["penta", "五角形"], ["octa", "八角形"], ["star", "星"],
  ["cross", "十字"], ["arrowr", "右矢印"], ["arrowl", "左矢印"], ["arrowb", "両矢印"], ["bubble", "ふきだし"], ["cloud", "雲"],
  ["cyl", "円柱"], ["doc", "書類"], ["sub", "決まった処理"], ["bracket", "かっこ"],
];
export const INK = ["#1D1D1F", "#8E8E93", "#FFFFFF", "#FF3B30", "#FF9500", "#FFCC00", "#34C759", "#00A3B4", "#007AFF", "#5856D6", "#AF52DE", "#FF2D78", "#A2845E"];
export const TINT = ["#FFFFFF", "#F2F2F7", "#D1D1D6", "#FFE1DF", "#FFE8CC", "#FFF4C2", "#DDF5E3", "#D3F1F4", "#D9EBFF", "#E3E2FA", "#F1E1FA", "#FFDDE8", "#EFE7DD"];
export const STICKY = ["#FFE680", "#FFC98A", "#FFB5B0", "#FFBEDA", "#D8C8FF", "#B4D9FF", "#A8E6E0", "#C2EBA2", "#E5E5EA", "#FFFFFF", "#3A3A3C"];
export const PEOPLE = ["#007AFF", "#E8453C", "#1E9E4A", "#AF52DE", "#D97400", "#00889A", "#D6246E", "#5856D6"];

export function dark(c) {  // その色の上に、白い文字を置くべきか
  const n = parseInt((c || "#FFFFFF").slice(1, 7), 16);
  const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  return .2126 * f(n >> 16) + .7152 * f(n >> 8 & 255) + .0722 * f(n & 255) < .3;
}
export const inkOn = c => c && c !== "none" && dark(c) ? "#FFFFFF" : "#1D1D1F";

const poly = (p, pts, w, h) => { pts.forEach(([x, y], i) => p[i ? "lineTo" : "moveTo"](x * w, y * h)); p.closePath(); };
const ngon = (n, a0 = -Math.PI / 2) => {
  const pts = Array.from({ length: n }, (_, i) => [Math.cos(a0 + i * 2 * Math.PI / n), Math.sin(a0 + i * 2 * Math.PI / n)]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
  return pts.map(([x, y]) => [(x - a) / (b - a), (y - c) / (d - c)]);
};
const STAR = (() => {
  const pts = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? .42 : 1, a = -Math.PI / 2 + i * Math.PI / 5; return [Math.cos(a) * r, Math.sin(a) * r]; });
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
  return pts.map(([x, y]) => [(x - a) / (b - a), (y - c) / (d - c)]);
})();
const cache = new Map();
/** 左上を 0,0 とした形。lines は、塗らない線だけの部分。 */
export function shapePath(kind, w, h) {
  const key = `${kind}|${w.toFixed(1)}|${h.toFixed(1)}`;
  let r = cache.get(key);
  if (r) return r;
  const p = new Path2D(), m = Math.min(w, h);
  let lines = null, open = false;
  switch (kind) {
    case "round": p.roundRect(0, 0, w, h, Math.min(16, m / 3)); break;
    case "pill": p.roundRect(0, 0, w, h, m / 2); break;
    case "ellipse": p.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, 7); break;
    case "diamond": poly(p, [[.5, 0], [1, .5], [.5, 1], [0, .5]], w, h); break;
    case "triangle": poly(p, [[.5, 0], [1, 1], [0, 1]], w, h); break;
    case "para": { const k = Math.min(.3, m * .3 / w); poly(p, [[k, 0], [1, 0], [1 - k, 1], [0, 1]], w, h); break; }
    case "trap": { const k = Math.min(.3, m * .3 / w); poly(p, [[k, 0], [1 - k, 0], [1, 1], [0, 1]], w, h); break; }
    case "hex": { const k = Math.min(.3, m * .3 / w); poly(p, [[k, 0], [1 - k, 0], [1, .5], [1 - k, 1], [k, 1], [0, .5]], w, h); break; }
    case "penta": poly(p, ngon(5), w, h); break;
    case "octa": poly(p, ngon(8, Math.PI / 8), w, h); break;
    case "star": poly(p, STAR, w, h); break;
    case "cross": poly(p, [[.33, 0], [.67, 0], [.67, .33], [1, .33], [1, .67], [.67, .67], [.67, 1], [.33, 1], [.33, .67], [0, .67], [0, .33], [.33, .33]], w, h); break;
    case "arrowr": { const k = 1 - Math.min(.5, h * .5 / w); poly(p, [[0, .25], [k, .25], [k, 0], [1, .5], [k, 1], [k, .75], [0, .75]], w, h); break; }
    case "arrowl": { const k = Math.min(.5, h * .5 / w); poly(p, [[1, .25], [k, .25], [k, 0], [0, .5], [k, 1], [k, .75], [1, .75]], w, h); break; }
    case "arrowb": { const k = Math.min(.45, h * .5 / w); poly(p, [[0, .5], [k, 0], [k, .25], [1 - k, .25], [1 - k, 0], [1, .5], [1 - k, 1], [1 - k, .75], [k, .75], [k, 1]], w, h); break; }
    case "bubble": {
      const b = h * .82, r0 = Math.min(16, m / 4);
      p.moveTo(r0, 0); p.arcTo(w, 0, w, b, r0); p.arcTo(w, b, 0, b, r0); p.lineTo(w * .36, b); p.lineTo(w * .2, h); p.lineTo(w * .2, b); p.arcTo(0, b, 0, 0, r0); p.arcTo(0, 0, w, 0, r0); p.closePath(); break;
    }
    case "cloud": {
      p.moveTo(w * .25, h * .92);
      p.bezierCurveTo(w * -.06, h * .98, w * -.06, h * .48, w * .15, h * .48); p.bezierCurveTo(w * .1, h * .12, w * .38, h * .02, w * .47, h * .2);
      p.bezierCurveTo(w * .58, h * -.1, w * .92, h * .04, w * .83, h * .38); p.bezierCurveTo(w * 1.06, h * .4, w * 1.06, h * .94, w * .78, h * .92); p.closePath(); break;
    }
    case "cyl": {
      const e = Math.min(h * .15, w * .2);
      p.moveTo(0, e); p.ellipse(w / 2, e, w / 2, e, 0, Math.PI, 0); p.lineTo(w, h - e); p.ellipse(w / 2, h - e, w / 2, e, 0, 0, Math.PI); p.closePath();
      lines = new Path2D(); lines.ellipse(w / 2, e, w / 2, e, 0, 0, Math.PI); break;
    }
    case "doc": p.moveTo(0, 0); p.lineTo(w, 0); p.lineTo(w, h * .86); p.bezierCurveTo(w * .7, h * .68, w * .4, h * 1.12, 0, h * .92); p.closePath(); break;
    case "sub": { p.rect(0, 0, w, h); const k = Math.min(16, w * .12); lines = new Path2D(); lines.moveTo(k, 0); lines.lineTo(k, h); lines.moveTo(w - k, 0); lines.lineTo(w - k, h); break; }
    case "bracket": {
      p.rect(0, 0, w, h); open = true;
      const k = Math.min(14, w * .15), r0 = Math.min(10, m / 4);
      lines = new Path2D(); lines.moveTo(k, 0); lines.arcTo(0, 0, 0, h, r0); lines.arcTo(0, h, k, h, r0); lines.lineTo(k, h);
      lines.moveTo(w - k, 0); lines.arcTo(w, 0, w, h, r0); lines.arcTo(w, h, w - k, h, r0); lines.lineTo(w - k, h); break;
    }
    default: p.rect(0, 0, w, h);
  }
  r = { path: p, lines, open };
  if (cache.size > 3000) cache.clear();
  cache.set(key, r);
  return r;
}
// 図形の中で文字を置ける範囲（左・上・幅・高さの割合）
const INNER = {
  ellipse: [.14, .14, .72, .72], diamond: [.22, .22, .56, .56], triangle: [.24, .42, .52, .54], para: [.14, 0, .72, 1], trap: [.14, 0, .72, 1], hex: [.12, 0, .76, 1],
  penta: [.16, .24, .68, .66], octa: [.08, .08, .84, .84], star: [.27, .33, .46, .42], cross: [.05, .33, .9, .34], arrowr: [.02, .25, .8, .5], arrowl: [.18, .25, .8, .5], arrowb: [.16, .25, .68, .5],
  bubble: [0, 0, 1, .82], cloud: [.14, .24, .72, .56], cyl: [0, .26, 1, .66], doc: [0, 0, 1, .82], sub: [.1, 0, .8, 1], pill: [.06, 0, .88, 1],
};
export function inner(kind, w, h) {
  const [a, b, c, d] = INNER[kind] || [0, 0, 1, 1], pad = Math.min(10, w * .08, h * .12);
  return { x: a * w + pad, y: b * h + pad, w: Math.max(8, c * w - pad * 2), h: Math.max(8, d * h - pad * 2) };
}
export const innerScale = kind => (INNER[kind] || [0, 0, 1, 1]).slice(2);
