// 書き出し。画像・PDF・表・バックアップ。
import { api, dialog, download, h, toast } from "./util.js";
import { drawItem, pic, votesOf, refsOf } from "./draw.js";
import { STATUS, tableGeo } from "./boxes.js";
import { BG, box, cross, everything, selected, store, ui, union } from "./view.js";
import { board, contents, withContents } from "./actions.js";
import { cloud } from "./net.js";

export const frames = () => store.sorted.filter(i => i.type === "frame").sort((a, b) => (a.ord ?? 1e9) - (b.ord ?? 1e9) || (Math.abs(a.y - b.y) > Math.min(a.h, b.h) / 2 ? a.y - b.y : a.x - b.x));

export async function render(r, { scale = 2, bg = store.meta.bg || BG, only = null, maxSide = 12000 } = {}) {
  const list = store.sorted.filter(i => i.type !== "comment" && (!only || only.has(i.id)) && (i.type === "mind" || cross(box(i), r)));
  await Promise.all(list.filter(i => i.type === "image").map(i => pic(i.src).ready));
  const k = Math.min(scale, maxSide / r.w, maxSide / r.h, Math.sqrt(8e7 / (r.w * r.h)));
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(r.w * k)); c.height = Math.max(1, Math.round(r.h * k));
  const x = c.getContext("2d");
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  x.setTransform(k, 0, 0, k, -r.x * k, -r.y * k);
  const env = { zoom: Math.max(k, 1), get: store.get, plain: true, uid: ui.uid, vote: ui.vote && !ui.vote.on ? ui.vote : null, bg: bg || "#FFFFFF" };
  for (const i of list) drawItem(x, i, env);
  return c;
}
const blobOf = (c, type, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error("大きすぎて画像にできませんでした。範囲を選んで書き出してください。")), type, q));
const grow = (r, p) => ({ x: r.x - p, y: r.y - p, w: r.w + p * 2, h: r.h + p * 2 });
const name = () => store.meta.title || "ボード";

async function toPNG(what, clear) {
  if (what === "sel") {
    const ids = new Set(withContents([...ui.sel])), one = selected()[0];
    const r = ids.size && ui.sel.size === 1 && one.type === "frame" ? one : grow(union([...ids].map(store.get).map(box)), 20);
    return download(await blobOf(await render(r, { only: one.type === "frame" && ui.sel.size === 1 ? null : ids, bg: clear ? null : undefined }), "image/png"), `${name()}.png`);
  }
  if (what === "frames") { for (const [i, f] of frames().entries()) download(await blobOf(await render(f), "image/png"), `${name()}_${String(i + 1).padStart(2, "0")}_${f.title || "枠"}.png`); return; }
  await download(await blobOf(await render(grow(everything(), 40), { bg: clear ? null : undefined }), "image/png"), `${name()}.png`);
}
/** 1ページ1枚の画像を並べただけの、最小の PDF。 */
async function toPDF(byFrame) {
  const list = byFrame ? frames() : [grow(everything(), 40)], enc = new TextEncoder(), parts = [], at = [];
  let len = 0;
  const put = d => { const b = typeof d === "string" ? enc.encode(d) : d; parts.push(b); len += b.length; };
  const obj = (n, d) => { at[n] = len; put(`${n} 0 obj\n`); [d].flat().forEach(put); put("\nendobj\n"); };
  put("%PDF-1.4\n");
  obj(1, "<</Type/Catalog/Pages 2 0 R>>"); obj(2, `<</Type/Pages/Count ${list.length}/Kids[${list.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}]>>`);
  for (const [i, r] of list.entries()) {
    const c = await render(r, { scale: 2.5, maxSide: 8000 }), jpg = new Uint8Array(await (await blobOf(c, "image/jpeg", .92)).arrayBuffer());
    const k = 842 / Math.max(r.w, r.h), w = (r.w * k).toFixed(2), hh = (r.h * k).toFixed(2), n = 3 + i * 3, draw = `q ${w} 0 0 ${hh} 0 0 cm /I Do Q`;
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${hh}]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`);
    obj(n + 1, [`<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`, jpg, "\nendstream"]);
    obj(n + 2, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`);
  }
  const start = len;
  put(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size ${at.length}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
  return download(new Blob(parts, { type: "application/pdf" }), `${name()}.pdf`);
}
function toCSV() {
  const kind = { sticky: "付箋", shape: "図形", text: "文字", card: "カード", mind: "マインドマップ", table: "表" }, where = new Map();
  for (const f of frames()) for (const id of contents(f)) where.set(id, f.title || "枠");
  const rows = [["種類", "文字", "枠", "色", "タグ", "票", "状態", "担当", "期限", "書いた人", "リンク", "経緯", "参考資料"]];
  for (const i of [...store.sorted].sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (!kind[i.type]) continue;
    const texts = i.type === "table" ? tableGeo(i).rows.map(r => i.cols.map(c => i.cells?.[`${r.i}:${c.i}`] || "").join(" | ")) : [i.type === "card" ? [i.text, i.desc].filter(Boolean).join("\n") : i.text];
    for (const t of texts) if (t?.trim()) rows.push([kind[i.type], t, where.get(i.id) || "", i.color || i.fill || "", (i.tags || []).join(" "), ui.vote ? votesOf(i, ui.vote.id) || "" : "", i.type === "card" ? STATUS[i.st || "todo"][0] : "", i.who || "", i.due || "", i.by || "", i.link || "", i.why || "", refsOf(i).map(([, r]) => `${r.t || ""} ${r.u}`.trim()).join("\n")]);
  }
  // 表計算ソフトが式として動かさないように、= などで始まる文字の前に印を付ける
  const cell = v => { v = String(v); if (/^[=+\-@\t]/.test(v)) v = `'${v}`; return /[",\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v; };
  return download(new Blob(["\uFEFF" + rows.map(r => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }), `${name()}.csv`);
}
export async function backup() {
  const r = await fetch(`/api/boards/${board}/backup`);
  if (!r.ok) throw new Error("バックアップを作れませんでした。");
  download(await r.blob(), `${name()}.wb.zip`);
}
export async function exportDialog(owner) {
  if (!everything()) return toast("まだ何もありません。");
  const has = frames().length, pick = h("div.choices"), clear = h("input", { type: "checkbox" });
  const items = [["png", "画像（PNG）", "ボード全体を1枚に"], ui.sel.size && ["sel", "選んだ所だけ（PNG）", "選んでいる部品か、枠の中"], has && !cloud && ["frames", "枠ごとの画像（PNG）", `${has}枚`], has && ["pdff", "PDF（枠ごとに1ページ）", `${has}ページ`], ["pdf", "PDF（全体を1ページ）", ""], ["csv", "表（CSV）", "付箋やカードの文字を、Excel などで開く"], owner && ["zip", "バックアップ", "このアプリで、そのまま読み込める"]].filter(Boolean);
  items.forEach(([v, t, n], i) => pick.append(h("label", {}, h("input", { type: "radio", name: "how", value: v, checked: i === 0 }), h("span", {}, h("b", {}, t), n && h("small", {}, n)))));
  const how = await dialog("書き出し", h("div", {}, pick, h("label.check", {}, clear, "画像の背景を透明にする")), [["やめる", null], ["書き出す", () => pick.querySelector(":checked").value, "main"]]);
  if (!how) return;
  try {
    if (how === "png" || how === "sel" || how === "frames") await toPNG(how, clear.checked);
    else if (how === "pdf" || how === "pdff") await toPDF(how === "pdff");
    else if (how === "csv") await toCSV(); else await backup();
    toast(cloud ? "書き出しました。" : "書き出しました。ダウンロードのフォルダにあります。");
  } catch (e) { toast(e.message, { warn: 1 }); }
}
/** 一覧に出す小さな絵。 */
export async function thumb() {
  const r = everything();
  if (!r) return;
  const W = 480, H = 300, k = Math.max(r.w / (W - 30), r.h / (H - 30)), w = Math.max(W * k, W), h2 = Math.max(H * k, H);
  const c = await render({ x: r.x + r.w / 2 - w / 2, y: r.y + r.h / 2 - h2 / 2, w, h: h2 }, { scale: W / w });
  await api(`/api/boards/${board}/thumb`, await blobOf(c, "image/webp", .85));
}
