// 右の面：コメント・枠の一覧・検索・前の版・AI・投票の結果。
import { $, ago, api, btn, closePop, cut, dialog, h, icon, pop, popKey, toast, uid } from "./util.js";
import * as A from "./actions.js";
import * as edit from "./edit.js";
import { label } from "./boxes.js";
import { pinBox, refsOf, VOTABLE, votesOf } from "./draw.js";
import { frames } from "./export.js";
import { linkDialog, drop } from "./bar.js";
import { fromMeeting } from "./meeting.js";
import { on, setTool } from "./input.js";
import { box, cam, cross, dirty, fitAll, goto, selected, setStore, store, toScreen, ui, union } from "./view.js";
import { Store } from "./store.js";
import { sizeOf } from "./mind.js";
import { STICKY } from "./shapes.js";
import { url } from "./net.js";
import { findRefs } from "./refs.js";
import { figure, route } from "./figures.js";
import { block, FW, OK, YET } from "./sheet.js";

const el = $("#side");
let open = null;
const TITLES = { comments: "コメント", frames: "枠", search: "探す", history: "前の版", ai: "AIに頼む", votes: "投票の結果" };
const BUILD = { comments, frames: frameList, search, history, ai, votes };
export function show(key) {
  if (key === "link") return selected().length && linkDialog();
  if (open === key && key !== "search") return hide();
  open = key; el.hidden = false; el.dataset.key = key;
  ui.showDone = key === "comments" && comments.done;
  draw(); dirty(); document.body.classList.add("sided");
  if (key === "search" || key === "ai") el.querySelector("input,textarea")?.focus();
}
export function hide() { if (open === "history") endPreview(); open = null; el.hidden = true; ui.showDone = false; document.body.classList.remove("sided"); dirty(); }
function draw() {
  const body = h("div.body", {}, BUILD[open]());
  el.replaceChildren(h("div.head", {}, h("h2", {}, TITLES[open]), btn("close", "閉じる", hide)), body);
}
/** 中身が変わったとき。書いている途中の欄は、作り直さない。 */
export function refresh() {
  if (popKey() === "thread") thread.sync?.();
  if (!open || open === "ai" || open === "history") return;
  if (open === "search") return search.run?.();
  if (el.contains(document.activeElement) && document.activeElement.matches("input,textarea")) return;
  draw();
}
const empty = t => h("p.hint.empty", {}, t);
/** 一覧から選んだ物の所へ動く。スマホでは一覧が画面をふさぐので閉じ、枠は、なぞって読めるように選ばないでおく。 */
const jumpTo = it => {
  const small = innerWidth <= 700;
  if (small) hide();
  goto(box(it), { max: Math.max(cam.z, .8), pad: small ? 12 : 200 });
  if (it.type !== "comment" && !(small && it.type === "frame")) A.select(it.id);
};

// ---- コメント ----
const talk = c => Object.entries(c.msgs || {}).map(([id, m]) => ({ id, ...m })).sort((a, b) => a.at - b.at);
function comments() {
  const all = [...store.items.values()].filter(i => i.type === "comment" && talk(i).length).sort((a, b) => talk(b).at(-1).at - talk(a).at(-1).at), list = all.filter(i => !!i.done === !!comments.done);
  return [h("div.seg", {}, [["未解決", 0], ["解決ずみ", 1]].map(([n, v]) => h("button", { "aria-pressed": String(!!comments.done === !!v), onclick() { comments.done = v; ui.showDone = !!v; draw(); dirty(); } }, `${n} ${all.filter(i => !!i.done === !!v).length}`))),
    list.length ? h("ul.rows", {}, list.map(c => { const m = talk(c); return h("li", {}, h("button", { onclick() { jumpTo(c); setTimeout(() => openThread(c.id), 360); } }, face(m[0]), h("span", {}, h("b", {}, m[0].name || "名前なし", h("small", {}, ago(m.at(-1).at))), h("span.two", {}, m[0].text), m.length > 1 && h("small", {}, `返信 ${m.length - 1}件`)))); })) : empty(comments.done ? "解決したコメントはまだありません。" : "左の道具の「コメント」を押して、気になる所をクリックすると書けます。")];
}
export const face = p => h("i.face", { vars: { "--c": p.color || "#8E8E93" }, title: p.name || "名前なし" }, [...(p.name || "?")][0]);
function writer(ph, run) {
  const t = h("textarea", { "data-focus": 1, rows: 1, placeholder: ph, "aria-label": ph, oninput() { t.style.height = "auto"; t.style.height = `${Math.min(160, t.scrollHeight)}px`; }, onkeydown(e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); go(); } if (e.key === "Escape") closePop(); } });
  const go = () => { const v = t.value.trim(); if (!v) return; t.value = ""; t.style.height = "auto"; run(cut(v, 5000)); };
  return h("div.field", {}, t, h("button", { title: "送る", "aria-label": "送る", onclick: go }, icon("export")));
}
const msg = text => ({ text, at: Date.now(), name: A.me.name || "名前なし", uid: A.me.uid, color: A.me.color });
const spot = c => { const b = pinBox(c, store.get, cam.z), p = toScreen(b.x, b.y); return { left: p.x, top: p.y, right: p.x + 32, bottom: p.y + 32, width: 32, height: 32 }; };
export function openThread(id) {
  const c = store.get(id);
  if (!c) return;
  closePop();
  const list = h("div.talk"), done = h("span.ends");
  const sync = thread.sync = () => {
    const c = store.get(id);
    if (!c) return closePop("thread");
    list.replaceChildren(...talk(c).map(m => h("div", {}, face(m), h("div", {}, h("b", {}, m.name, h("small", {}, ago(m.at))), h("p", {}, m.text)), m.uid === A.me.uid && !store.readonly && btn("trash", "このコメントを消す", () => { talk(c).length > 1 ? store.change([[id, { [`msgs/${m.id}`]: null }]]) : (closePop(), store.change([[id, null]])); }))));
    done.replaceChildren(...(store.readonly ? [] : [h("button.btn.small", { onclick() { store.change([[id, { done: c.done ? null : 1 }]]); if (!c.done) closePop(); } }, icon("check"), c.done ? "未解決に戻す" : "解決した")]));
  };
  sync(); ui.sel = new Set([id]); dirty();
  pop("thread", spot(c), () => [h("div.top", {}, h("h3", {}, "コメント"), done), list, !store.readonly && writer("返信を書く", v => store.change([[id, { [`msgs/${uid()}`]: msg(v) }]]))], { side: "right", cls: "thread", onclose() { ui.sel.delete(id); thread.sync = null; dirty(); } });
  list.scrollTop = 1e6;
}
const thread = {};
export function newComment(p, hook) {
  const at = toScreen(p.x, p.y);
  pop("comment", { left: at.x, top: at.y - 16, right: at.x, bottom: at.y, width: 0, height: 0 }, () => [h("h3", {}, "コメント"), writer("ここについて書く", v => {
    closePop(); const id = uid();
    store.change([[id, { $new: 1, type: "comment", x: p.x, y: p.y, ...(hook || {}), msgs: { [uid()]: msg(v) } }]]);
  })], { side: "right", cls: "thread" });
}

// ---- 枠・検索 ----
function frameList() {
  const list = frames();
  const move = (i, d) => { const o = list.map(f => f.id), [x] = o.splice(i, 1); o.splice(i + d, 0, x); store.change(o.map((id, n) => [id, { ord: n + 1 }])); };
  return list.length ? [h("ul.rows", {}, list.map((f, i) => h("li", {}, h("button", { onclick: () => jumpTo(f) }, h("i.num", {}, i + 1), h("span", {}, h("b", {}, f.title || "枠"))), !store.readonly && h("span.ends", {}, i > 0 && btn("alignt", "前へ", () => move(i, -1)), i < list.length - 1 && btn("alignb", "後ろへ", () => move(i, 1)))))), h("button.btn.main.wide", { onclick: () => on.present("start") }, icon("play"), "発表を始める")] : [empty("枠を作ると、発表のページになります。左の道具の「枠」で囲んでください。")];
}
function search() {
  const q = h("input", { type: "search", placeholder: "ボードの中の言葉", "aria-label": "探す言葉", value: search.q || "", oninput: () => run(), onkeydown(e) { if (e.key === "Enter" && !e.isComposing) { const l = found(); if (l.length) { search.n = ((search.n ?? -1) + (e.shiftKey ? -1 : 1) + l.length) % l.length; jumpTo(l[search.n]); q.focus(); } } if (e.key === "Escape") hide(); } });
  const out = h("div");
  const norm = s => s.normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96));
  const found = () => { const w = norm(q.value.trim()); return w ? store.sorted.filter(i => norm(`${label(i)} ${(i.tags || []).join(" ")} ${i.why || ""} ${refsOf(i).map(([, r]) => `${r.t} ${r.n || ""}`).join(" ")}`).includes(w)) : []; };
  const run = search.run = () => {
    if (search.q !== q.value) search.n = null;
    search.q = q.value;
    const l = found();
    out.replaceChildren(!q.value.trim() ? empty("付箋・図形・カード・表・コメントの文字と、経緯・参考資料から探します。") : l.length ? h("ul.rows", {}, l.slice(0, 200).map(i => h("li", {}, h("button", { onclick: () => jumpTo(i) }, h("i.chip", { vars: { "--c": i.color || i.fill || "#D1D1D6" } }), h("span.two", {}, label(i)))))) : empty("見つかりませんでした。"));
  };
  run();
  return [h("div.group", {}, q), out];
}

// ---- 前の版 ----
let real = null;
function endPreview() { if (!real) return; const s = real; real = null; setStore(s); $("#state").hidden = true; ui.sel.clear(); A.picked(); dirty(); on.menuSync?.(); }
function history() {
  const out = h("div", {}, empty("読み込み中…"));
  api(`/api/boards/${A.board}/history`).then(l => out.replaceChildren(l.length ? h("ul.rows", {}, l.map(v => h("li", {}, h("button", { onclick: e => peek(v, e.currentTarget) }, icon("history"), h("span", {}, h("b", {}, ago(v.at * 1000))))))) : empty("前の版は、書いている間に10分おきに残ります。")), e => out.replaceChildren(empty(e.message)));
  return [h("p.hint", {}, "選ぶと、その時の様子を見られます。戻すまで、いまのボードは変わりません。"), out];
}
async function peek(v, b) {
  try {
    const { items } = await api(`/api/boards/${A.board}/history/${v.name}`), s = new Store();
    real ||= store; s.load(items); s.readonly = true; edit.end(); setStore(s); setTool("select"); ui.sel.clear(); A.picked(); fitAll();
    for (const x of el.querySelectorAll("li button")) x.setAttribute("aria-current", String(x === b));
    $("#state").replaceChildren(h("span", {}, `${ago(v.at * 1000)} の様子`), h("button.btn.small", { onclick: endPreview }, "いまに戻る"), h("button.btn.small.main", { async onclick() { endPreview(); try { await api(`/api/boards/${A.board}/restore`, { name: v.name }); hide(); toast("この版に戻しました。戻す前の様子も、前の版に残っています。"); } catch (e) { toast(e.message, { warn: 1 }); } } }, "この版に戻す"));
    $("#state").hidden = false;
  } catch (e) { toast(e.message, { warn: 1 }); }
}

// ---- 投票の結果 ----
function votes() {
  const v = store.meta.vote;
  if (!v) return [empty("まだ投票をしていません。右上の投票のボタンから始められます。")];
  if (v.on) return [empty("投票が終わると、ここに結果が出ます。")];
  const l = store.sorted.filter(i => VOTABLE.has(i.type)).map(i => [votesOf(i, v.id), i]).filter(x => x[0]).sort((a, b) => b[0] - a[0]), top = l[0]?.[0] || 1;
  return [l.length ? h("ul.rows", {}, l.map(([n, i]) => h("li", {}, h("button", { onclick: () => jumpTo(i) }, h("i.num", {}, n), h("span", {}, h("span.two", {}, label(i) || "（文字なし）"), h("i.meter", { vars: { "--w": `${n / top * 100}%` } })))))) : empty("票が入りませんでした。"),
    !store.readonly && h("button.btn.wide", { onclick() { store.change([["meta", { vote: null }], ...[...store.items.values()].filter(i => i.votes).map(i => [i.id, { votes: null }])]); hide(); } }, "結果を消す")];
}

// ---- AI ----
const HOW = [["ideas", "アイデア", "テーマを書く（例：新しい展示の見せ方）", "付箋を出す"], ["sort", "付箋に分ける", "会議のメモや、長い文章を貼る", "付箋に分ける"], ["mind", "マインドマップ", "広げたいテーマか、もとの文章", "マインドマップにする"], ["flow", "流れ図", "手順の説明を書く", "流れ図にする"]];
let job = null;
const memo = { how: "ideas", text: "", n: 12, meeting: "", chart: "" };
const CHART = [["", "合う図を選んでもらう"], ["venn", "ベン図（共通と違い）"], ["quad", "四象限（2つの物差し）"], ["scale", "両はしの軸（ちょうどよい所）"], ["tree", "問いの分解（枝分かれ）"]];
async function work(b, body, done) {
  if (job) return job.abort();
  job = new AbortController();
  const name = b.textContent, t0 = Date.now(), tick = setInterval(() => { b.lastChild.textContent = `考え中 ${Math.round((Date.now() - t0) / 1000)}秒（押すと中止）`; }, 500);
  b.lastChild.textContent = "考え中（押すと中止）"; b.classList.add("busy");
  try { done(await api("/api/ai", body, { signal: job.signal })); }
  catch (e) { if (e.name !== "AbortError") toast(e.message, { warn: 1, ms: 9000 }); }
  finally { clearInterval(tick); job = null; b.lastChild.textContent = name; b.classList.remove("busy"); }
}
function ai() {
  if (on.role() !== "owner") return [empty("AIは、このボードの持ち主の画面でだけ使えます。")];
  const how = HOW.find(x => x[0] === memo.how), texts = selected().filter(i => (i.text || "").trim() && ["sticky", "card", "shape", "text"].includes(i.type));
  const t = h("textarea", { rows: 7, placeholder: how[2], "aria-label": how[2], oninput() { memo.text = t.value; } }); t.value = memo.text;
  const pick = h("select", { "aria-label": "会議ログ", onchange() { memo.meeting = pick.value; t.hidden = !!pick.value; } }, h("option", { value: "" }, "上の文章を使う"));
  if (memo.how !== "ideas") api("/api/meetings").then(l => { l.forEach(m => pick.append(h("option", { value: m.id }, `${m.title}（${m.when}）`))); pick.value = memo.meeting; t.hidden = !!pick.value; pick.closest(".group").hidden = !l.length; }, () => {});
  const go = h("button.btn.main.wide", { onclick() {
    const text = memo.how === "ideas" ? `テーマ：${t.value}\n枚数：${memo.n}` : t.value, meeting = memo.how === "ideas" ? "" : memo.meeting;
    if (!meeting && !t.value.trim()) return t.focus();
    work(go, { task: memo.how, text, meeting }, d => { try { ({ ideas: putIdeas, sort: putSort, mind: putMind, flow: putFlow })[memo.how](d, t.value.trim()); } catch (e) { console.error(e); toast("返事の形が思ったものと違いました。もう一度試してください。", { warn: 1 }); } });
  } }, icon("ai"), h("span", {}, how[3]));
  const c = h("button.btn.wide", { disabled: texts.length < 3, onclick: () => work(c, { task: "cluster", text: texts.map((i, n) => `${n + 1}. ${i.text}`).join("\n") }, d => putCluster(d, texts)) }, icon("group"), h("span", {}, "似たものでまとめる"));
  const s = h("button.btn.wide", { disabled: texts.length < 2, onclick: () => work(s, { task: "summary", text: texts.map(i => `- ${i.text}`).join("\n") }, d => putSummary(d, texts)) }, icon("text"), h("span", {}, "要点をまとめる"));
  const say = l => l.map((i, n) => `${n + 1}. ${[i.text, i.desc].filter(Boolean).join("　").replaceAll("\n", " ")}${i.color === OK ? "（きまった）" : i.color === YET ? "（まだ決まっていない）" : ""}`).join("\n");
  const shape = h("select", { "aria-label": "図の形", onchange() { memo.chart = shape.value; } }, CHART.map(([k, n]) => h("option", { value: k }, n))); shape.value = memo.chart;
  const f = h("button.btn.wide", { disabled: texts.length < 3, onclick: () => work(f, { task: "figure", text: `形：${shape.value ? shape.selectedOptions[0].textContent : "おまかせ"}\n\n${say(texts)}` }, d => putFigure(d, texts)) }, icon("chart"), h("span", {}, "図で整理する"));
  const r = h("button.btn.wide", { disabled: !texts.length, onclick: () => work(r, { task: "route", text: say(texts) }, d => putRoute(d, texts)) }, icon("route"), h("span", {}, "決めるまでの道のりを考える"));
  const k = h("button.btn.wide", { disabled: !texts.length, onclick: () => findRefs(texts.map(i => i.id)) }, icon("refs"), h("span", {}, "参考資料をウェブで探す"));
  return [
    h("h3", {}, "会議のまとめ"), h("button.btn.wide", { onclick: () => fromMeeting(A.board) }, icon("ai"), h("span", {}, store.meta.plan ? "まとめを新しくする" : "会議から作る")),
    h("h3.gap", {}, "新しく作る"),
    h("div.seg.four", {}, HOW.map(([k, n]) => h("button", { "aria-pressed": String(k === memo.how), onclick() { memo.how = k; draw(); } }, n))), t,
    memo.how === "ideas" ? h("label.line", {}, "枚数", (x => (x.value = memo.n, x))(h("select", { onchange(e) { memo.n = +e.target.value; } }, [6, 12, 20, 30].map(n => h("option", { value: n }, `${n}枚`))))) : h("label.line.group", { hidden: true }, "会議ログ", pick), go,
    h("h3.gap", {}, texts.length ? `選んでいる${texts.length}枚を整理する` : "選んだ付箋を整理する"), !texts.length && h("p.hint", {}, "ボードの付箋を囲んで選ぶと使えます。"), c, s, h("div.pair", {}, h("div.group", {}, shape), f), r, k,
    texts.length > 0 && h("p.hint", {}, "図と道のりは、もとの付箋を残したまま、空いた所に作ります。"),
    h("p.hint.gap", {}, "入力した文章と選んだ付箋の文字は、Claude に送られます。画像は送りません。ウェブの検索に使うのは、人や会社の名前を除いた短い言葉だけです。")];
}
export const syncAI = () => { if (open === "ai" && !job && !el.contains(document.activeElement)) draw(); };

const str = (v, n = 400) => String(v ?? "").slice(0, n), arr = v => Array.isArray(v) ? v : [];
const base = (type, p) => ({ id: uid(), type, ...p });
function putIdeas(d) {
  const l = arr(d.notes).map(x => str(x)).filter(Boolean);
  if (!l.length) throw new Error("空");
  const n = Math.ceil(Math.sqrt(l.length * 1.4));
  drop(l.map((text, i) => base("sticky", { x: (i % n) * 220, y: Math.floor(i / n) * 220, w: 200, h: 200, color: "#FFE680", text, z: i })));
}
const COLORS = STICKY.slice(0, 8);
/** 見出しごとの枠に、付箋を並べる。 */
function columns(title, groups, x0 = 0, y0 = 0) {
  const out = [], per = 2, s = 180, g = 16, fw = per * (s + g) + g + 24, cols = Math.min(4, Math.ceil(Math.sqrt(groups.length * 1.3))), ys = Array(cols).fill(y0 + (title ? 110 : 0));
  if (title) out.push(base("text", { x: x0, y: y0, w: 600, h: 50, fs: 36, b: 1, auto: 1, text: title }));
  groups.forEach((gr, i) => {
    const c = ys.indexOf(Math.min(...ys)), x = x0 + c * (fw + 32), y = ys[c], rows = Math.max(1, Math.ceil(gr.notes.length / per)), fh = 76 + rows * (s + g) + 8;
    out.push(base("frame", { x, y, w: fw, h: fh, title: gr.title, z: 0 }), base("text", { x: x + 20, y: y + 18, w: fw - 40, h: 34, fs: 24, b: 1, auto: 0, text: gr.title, z: 1 }));
    gr.notes.forEach((n, k) => out.push({ ...n, x: x + 20 + (k % per) * (s + g), y: y + 72 + Math.floor(k / per) * (s + g), w: s, h: s, z: 2 + k, color: n.color || COLORS[i % COLORS.length] }));
    ys[c] += fh + 48;
  });
  return out;
}
function putSort(d) {
  const groups = arr(d.groups).map(g => ({ title: str(g.title, 60), notes: arr(g.notes).map(t => base("sticky", { text: str(t) })).filter(n => n.text) })).filter(g => g.notes.length);
  if (!groups.length) throw new Error("空");
  drop(columns(str(d.title, 80), groups), { select: false });
}
function putMind(d) {
  const out = [], add = (n, up, depth, side) => { const id = uid(); out.push({ id, type: "mind", text: str(n.text, 100), ord: out.length, ...(up ? { up } : { x: 0, y: 0 }), ...(side ? { side } : {}) }); if (depth < 5) { const c = arr(n.children); c.forEach((k, i) => add(k, id, depth + 1, depth === 0 ? (i < Math.ceil(c.length / 2) ? 1 : -1) : 0)); } };
  add(d, null, 0);
  if (out.length < 2) throw new Error("空");
  Object.assign(out[0], sizeOf(out[0], 0));
  drop(out, { select: false }); fitTo(out);
}
const fitTo = items => goto(union(items.map(i => store.get(i.id)).filter(Boolean).map(box)), { max: 1 });
/** 手順を上から段に分け、線の交わりが減るように横の順を決める。 */
function putFlow(d) {
  const nodes = arr(d.nodes).slice(0, 60).map(n => ({ key: str(n.id, 40), kind: n.kind, text: str(n.text, 100) })), by = new Map(nodes.map(n => [n.key, n])), edges = arr(d.edges).map(e => ({ a: by.get(str(e.from, 40)), b: by.get(str(e.to, 40)), text: str(e.label, 40) })).filter(e => e.a && e.b && e.a !== e.b);
  if (!nodes.length) throw new Error("空");
  const seen = new Set(), path = new Set(), fwd = [];
  const walk = n => { seen.add(n); path.add(n); for (const e of edges) if (e.a === n) { if (path.has(e.b)) continue; fwd.push(e); if (!seen.has(e.b)) walk(e.b); } path.delete(n); };
  for (const n of [...nodes].sort((a, b) => (a.kind !== "start") - (b.kind !== "start"))) if (!seen.has(n)) walk(n);
  for (const n of nodes) n.lv = 0;
  for (let i = 0; i < nodes.length; i++) { let m = false; for (const e of fwd) if (e.b.lv < e.a.lv + 1) { e.b.lv = e.a.lv + 1; m = true; } if (!m) break; }
  const rows = []; for (const n of nodes) (rows[n.lv] ||= []).push(n);
  rows.forEach(r => r.forEach((n, i) => { n.cx = (i - (r.length - 1) / 2) * 280; }));
  for (let k = 0; k < 6; k++) for (const r of rows) {
    for (const n of r) { const near = fwd.filter(e => e.a === n || e.b === n).map(e => (e.a === n ? e.b : e.a).cx); n.want = near.length ? near.reduce((a, b) => a + b, 0) / near.length : n.cx; }
    r.sort((a, b) => a.want - b.want); const c = r.reduce((a, n) => a + n.want, 0) / r.length; r.forEach((n, i) => { n.cx = c + (i - (r.length - 1) / 2) * 280; });
  }
  const LOOK = { start: ["pill", 200, 70, "#DDF5E3"], end: ["pill", 200, 70, "#E5E5EA"], decision: ["diamond", 240, 150, "#FFF4C2"], step: ["round", 200, 90, "#FFFFFF"] };
  let y = 0; const out = [];
  rows.forEach(r => { const hh = Math.max(...r.map(n => (LOOK[n.kind] || LOOK.step)[2])); for (const n of r) { const [kind, w, t, fill] = LOOK[n.kind] || LOOK.step; n.item = uid(); out.push({ id: n.item, type: "shape", kind, x: n.cx - w / 2, y: y + (hh - t) / 2, w, h: t, fill, stroke: "#1D1D1F", sw: 2, fs: 16, text: n.text, z: 2 }); } y += hh + 80; });
  const midX = nodes.reduce((a, n) => a + n.cx, 0) / nodes.length;
  for (const e of edges) {
    const { a, b } = e, far = b.lv !== a.lv + 1, dx = b.cx - a.cx;  // 戻る線と、段を飛ばす線は、外側を回す
    const out1 = far ? (Math.min(a.cx, b.cx) < midX - 1 ? "l" : "r") : a.kind === "decision" && Math.abs(dx) > 10 ? (dx < 0 ? "l" : "r") : "b";
    out.push(base("line", { a: { id: a.item, side: out1 }, b: { id: b.item, side: far ? out1 : "t" }, route: "elbow", color: "#1D1D1F", sw: 2, sb: "arrow", z: 1, ...(e.text ? { text: e.text } : {}) }));
  }
  const top = Math.min(...out.filter(i => i.x != null).map(i => i.x));
  if (d.title) out.push(base("text", { x: top, y: -90, w: 400, h: 44, fs: 30, b: 1, auto: 1, text: str(d.title, 80) }));
  drop(out, { select: false });
}
function putCluster(d, src) {
  const left = new Set(src.map(i => i.id)), groups = arr(d.groups).map(g => ({ title: str(g.title, 60), notes: arr(g.ids).map(n => src[n - 1]).filter(i => i && left.delete(i.id)) })).filter(g => g.notes.length);
  const rest = src.filter(i => left.has(i.id)); if (rest.length) groups.push({ title: "その他", notes: rest });
  const now = store.items, b = union(src.map(box)), all = store.sorted.filter(i => !src.some(s => s.id === i.id) && i.type !== "comment").map(box), u = all.length && union(all);
  const plan = columns("", groups, 0, 0), size = union(plan.map(i => ({ x: i.x, y: i.y, w: i.w || 0, h: i.h || 0 })));
  // もとの場所に広げると、ほかの部品に重なるときは、右の空いた所に置く
  const hit = u && all.some(r => r.x < b.x + size.w + 20 && r.x + r.w > b.x - 20 && r.y < b.y + size.h + 20 && r.y + r.h > b.y - 20), ox = hit ? u.x + u.w + 120 : b.x, oy = hit ? u.y : b.y, z = store.top();
  store.change(plan.map(i => now.has(i.id) ? [i.id, { x: i.x + ox, y: i.y + oy, w: i.w, h: i.h, z: z + i.z, g: null, ...(now.get(i.id).type === "text" ? { auto: 0 } : {}) }] : [i.id, { $new: 1, ...(({ id, ...o }) => o)(i), x: i.x + ox, y: i.y + oy, z: z + i.z, by: A.me.name }]));
  A.select([]); fitTo(plan);
}
/** もとの付箋のそば（右）に置く。ふさがっていれば、ボードの右の空いた所へ。 */
function beside(b, src) {
  const near = union(src.map(box)), all = store.sorted.filter(i => i.type !== "comment").map(box), u = union(all), at = { x: near.x + near.w + 80, y: near.y, w: FW, h: b.h };
  const p = all.some(r => cross(r, { x: at.x - 20, y: at.y - 40, w: at.w + 40, h: at.h + 60 })) ? { x: u.x + u.w + 120, y: near.y } : at, z = store.top();
  store.change(b.items.map(({ id, ...i }, n) => {
    if (i.x != null) { i.x += p.x; i.y += p.y; }
    for (const e of ["a", "b"]) if (i.type === "line" && !i[e].id) i[e] = { x: i[e].x + p.x, y: i[e].y + p.y };
    return [id, { $new: 1, ...i, z: z + n, by: A.me.name }];
  }));
  A.select([]); fitTo(b.items);
}
function putFigure(d, src) {
  if (!d.chart) return toast(`図にしませんでした。${str(d.reason)}`, { ms: 15000 });
  const own = i => { const n = src[i.id - 1]; return n ? { ...i, t: n.text.replaceAll("\n", ""), color: n.type === "sticky" ? n.color : YET, why: [...str(n.why, 5000).split("\n"), ...i.why].filter(Boolean) } : i; }, c = d.chart;
  for (const [o, k] of [[c.a, "items"], [c.b, "items"], [c, "both"], [c, "items"], ...(c.branches || []).map(b => [b, "items"])]) if (o?.[k]) o[k] = o[k].map(own);
  if (c.cells) c.cells = c.cells.map(l => l.map(own));
  beside(block(c.title || "図", (s, y) => figure(s, y, c, c.title)), src);
}
function putRoute(d, src) { beside(block(d.title || "決めるまでの道のり", (s, y) => route(s, y, d), "#F3EFFC"), src); }
function putSummary(d, src) {
  const pts = arr(d.points).map(p => `・${str(p)}`); if (!pts.length) throw new Error("空");
  const b = union(src.map(box)), id = A.add({ type: "shape", kind: "round", x: b.x + b.w + 40, y: b.y, w: 420, h: 120, fill: "#FFFFFF", stroke: "#007AFF", sw: 2, fs: 17, al: "l", va: "t", text: `${str(d.title, 80)}\n\n${pts.join("\n")}` });
  goto(union([b, box(store.get(id))]), { max: 1 });
}

// ---- カードの中身 ----
export async function cardDialog(id) {
  edit.end();
  const c = store.get(id); if (!c || store.readonly) return;
  const f = (tag, k, p) => { const x = h(tag, { "aria-label": p.name, ...p }); x.value = c[k] || ""; return x; };
  const t = f("input", "text", { name: "題名", placeholder: "題名", maxlength: 200 }), d = f("textarea", "desc", { name: "説明", placeholder: "説明", rows: 5 }), who = f("input", "who", { name: "担当", placeholder: "名前", maxlength: 30 }), due = f("input", "due", { name: "期限", type: "date" }), st = h("select", {}, [["todo", "未着手"], ["doing", "進行中"], ["done", "完了"]].map(([v, n]) => h("option", { value: v }, n)));
  st.value = c.st || "todo";
  const ok = await dialog("カード", h("div", {}, h("div.group", {}, t), h("div.group", {}, d), h("div.group.form", {}, h("label", {}, "状態", st), h("label", {}, "担当", who), h("label", {}, "期限", due))), [["やめる", null], ["保存", true, "main"]]);
  if (!ok || !store.get(id)) return;
  A.select(id);
  // 自分が変えた項目だけを書く。開いている間に、ほかの人が変えた項目は残す
  const p = Object.fromEntries([["text", t], ["desc", d], ["who", who], ["due", due], ["st", st]].filter(([k, x]) => x.value.trim() !== (c[k] || (k === "st" ? "todo" : "")).trim()).map(([k, x]) => [k, x.value.trim() || null]));
  if (Object.keys(p).length) A.patch(p);
}
/** 画像の切り抜き。もとの画像は残るので、あとで広げ直せる。 */
export async function cropDialog(id) {
  const it = store.get(id), W = 520, k = Math.min(W / it.nw, 380 / it.nh), w = it.nw * k, hh = it.nh * k, c = [...(it.crop || [0, 0, 1, 1])];
  const area = h("div.area", {}, ["nw", "ne", "se", "sw"].map(n => h("i", { "data-k": n }))), stage = h("div.crop", { style: { width: `${w}px`, height: `${hh}px` } }, h("img", { src: await url(it.src), alt: "", draggable: false }), area);
  const paint = () => Object.assign(area.style, { left: `${c[0] * w}px`, top: `${c[1] * hh}px`, width: `${c[2] * w}px`, height: `${c[3] * hh}px` });
  paint();
  area.addEventListener("pointerdown", e => {
    e.preventDefault(); area.setPointerCapture(e.pointerId);
    const s = [...c], x0 = e.clientX, y0 = e.clientY, key = e.target.dataset.k || "";
    const mv = e => {
      const dx = (e.clientX - x0) / w, dy = (e.clientY - y0) / hh, lim = (v, a, b) => Math.min(b, Math.max(a, v));
      if (!key) { c[0] = lim(s[0] + dx, 0, 1 - s[2]); c[1] = lim(s[1] + dy, 0, 1 - s[3]); }
      else { if (key[1] === "w") { c[0] = lim(s[0] + dx, 0, s[0] + s[2] - .05); c[2] = s[0] + s[2] - c[0]; } else c[2] = lim(s[2] + dx, .05, 1 - s[0]); if (key[0] === "n") { c[1] = lim(s[1] + dy, 0, s[1] + s[3] - .05); c[3] = s[1] + s[3] - c[1]; } else c[3] = lim(s[3] + dy, .05, 1 - s[1]); }
      paint();
    };
    area.addEventListener("pointermove", mv); area.addEventListener("pointerup", () => area.removeEventListener("pointermove", mv), { once: true });
  });
  const ok = await dialog("切り抜き", stage, [["もとに戻す", () => { c.splice(0, 4, 0, 0, 1, 1); paint(); return false; }], ["やめる", null], ["切り抜く", true, "main"]]);
  const now = store.get(id); if (!ok || !now) return;
  const o = now.crop || [0, 0, 1, 1], s = now.w / (o[2] * now.nw), full = c.every((v, i) => Math.abs(v - [0, 0, 1, 1][i]) < 1e-6);
  store.change([[id, { crop: full ? null : c, w: c[2] * now.nw * s, h: c[3] * now.nh * s, x: now.x + (c[0] - o[0]) * now.nw * s, y: now.y + (c[1] - o[1]) * now.nh * s }]]);
}
