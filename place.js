// 会議のまとめを、ボードに置く所。アプリから「できた」と届いたら、いまのボードに合わせて並べる。
// 前の版にだれも手を入れていなければ入れ替え、手が入っていれば、前の版は消さずに右へ移す。どちらも、1回の「元に戻す」で戻る。
import { api, h, icon, toast, uid } from "./util.js";
import { board } from "./actions.js";
import { arrange } from "./arrange.js";
import { sized } from "./boxes.js";
import * as edit from "./edit.js";
import { union } from "./route.js";
import { clean } from "./store.js";
import { box, cross, fitAll, goto, store, ui } from "./view.js";

const GAP = 240;
// 参考資料は、並べたあとに裏で付くので、手を入れたとはみなさない。新しい版の同じ論点へ引き継ぐ
const OWN = new Set(["z", "refs", "ask"]);
const same = (a, b) => { const flat = o => JSON.stringify(Object.entries(clean(o)).filter(([k, v]) => !OWN.has(k) && v != null).sort((p, q) => p[0] < q[0] ? -1 : 1)); return flat(a) === flat(b); };
const boxes = l => l.filter(i => i.type !== "line" && i.type !== "comment").map(box);
const right = () => { const all = union(boxes(store.sorted)); return all ? { x: all.x + all.w + GAP, y: all.y } : { x: 0, y: 0 }; };

/** 前の版の場所と、そこにある物。触った所や足した物があれば、kept を true にする。 */
function before(was) {
  const old = Object.keys(was).map(store.get).filter(Boolean);
  if (!old.length) return null;
  const area = union(boxes(old)); if (!area) return null;
  const mid = i => { const b = box(i); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; }, within = p => p.x > area.x && p.x < area.x + area.w && p.y > area.y && p.y < area.y + area.h;
  const added = [...store.items.values()].filter(i => i.type !== "meta" && !was[i.id] && (i.type === "comment" ? was[i.on] : i.type === "line" ? was[i.a?.id] || was[i.b?.id] || within(mid(i)) : within(mid(i))));
  const busy = [...ui.peers.values()].some(p => was[p.edit]);
  return { old, added, area, kept: busy || added.length > 0 || old.length < Object.keys(was).length || old.some(i => !same(i, was[i.id])) };
}
function shift(i, dx, dy) {
  if (i.type === "line") { const p = {}; for (const e of ["a", "b"]) if (!i[e].id) p[e] = { ...i[e], x: i[e].x + dx, y: i[e].y + dy }; return Object.keys(p).length ? [i.id, p] : null; }
  return i.x == null || i.type === "mind" && i.up || i.type === "comment" && i.on ? null : [i.id, { x: i.x + dx, y: i.y + dy }];
}

/** 前の版の参考資料を、同じことを調べる論点か、同じ文の部品に渡す。人が足した資料の行き先がなければ true。 */
function inherit(old, items) {
  const by = new Map(), key = i => [i.ask && `a:${i.ask}`, i.text && `t:${i.text.replaceAll("\n", "")}`].filter(Boolean); let lost = false;
  for (const i of items) for (const k of key(i)) if (!by.has(k)) by.set(k, i);
  for (const i of old) if (Object.keys(i.refs || {}).length) {
    const to = key(i).map(k => by.get(k)).find(Boolean);
    if (to) Object.assign(to, { refs: { ...to.refs, ...i.refs }, ask: to.ask || i.ask }); else if (Object.values(i.refs).some(r => r?.by)) lost = true;
  }
  return lost;
}

export function place(m) {
  if (store.readonly || store.meta.plan === m.n || store.meta.part === m.n) return;
  if (ui.drag || store.txn && !ui.edit) return void setTimeout(() => place(m), 300);  // 動かしている途中には割り込まない
  edit.end();
  const { data, n } = m, r = arrange(data, { pics: m.pics, live: m.live }), empty = !store.sorted.length, prev = data.part ? null : before(m.was || {}), ops = [], gone = new Set();
  let at = right();
  if (prev) {
    const { old, added, area } = prev, kept = prev.kept = inherit(old, r.items) || prev.kept;
    if (kept) {
      const dx = at.x - area.x, dy = 0, tag = { type: "text", text: "前の版", x: at.x, y: area.y - 70, w: 10, h: 10, fs: 36, b: 1, auto: 1, tc: "#6E6E73", z: store.top() };
      for (const i of [...old, ...added]) { gone.add(i.id); const op = shift(i, dx, dy); if (op) ops.push(op); }
      ops.push([uid(), { $new: 1, ...tag, ...sized(tag) }]);
    } else for (const i of old) { gone.add(i.id); ops.push([i.id, null]); }
    const here = { x: area.x, y: area.y, w: r.w, h: r.h }, rest = boxes(store.sorted.filter(i => !gone.has(i.id)));
    const free = !rest.some(b => cross(b, here)) && !(kept && here.x + here.w + 40 > at.x);
    if (free) at = { x: area.x, y: area.y };
    else if (kept) at = { x: at.x + area.w + GAP, y: area.y };
  }
  const z = store.top();
  for (const { id, ...i } of r.items) {
    const it = { ...i, z: z + i.z };
    if (it.x != null) { it.x += at.x; it.y += at.y; }
    for (const e of ["a", "b"]) if (it.type === "line" && !it[e].id) it[e] = { x: it[e].x + at.x, y: it[e].y + at.y };
    ops.push([id, { $new: 1, ...it }]);
  }
  ops.push(["meta", { [data.part ? "part" : "plan"]: n, ...(m.rename && data.title ? { title: data.title } : {}) }]);
  store.change(ops); store.flush();
  const show = () => goto({ x: at.x, y: at.y, w: r.w, h: r.h }, { max: 1 });
  if (empty) fitAll({ ms: 0 });
  else toast(prev?.kept ? "まとめを新しくしました。手が入っていた前の版は、右に残してあります。" : prev ? "まとめを新しくしました。" : "まとめを並べました。", { action: "見る", ms: 12000, run: show });
}

// ---- 進み具合 ----
let now = { state: "none" }, since = 0;
export function making(m) { now = m; since = Date.now() - (m.sec || 0) * 1000; }
const tell = body => api(`/api/boards/${board}/making`, body).then(making, e => toast(e.message, { warn: 1 }));
/** 上の真ん中に出す札。何もなければ null。 */
export function pill(again) {
  const act = (label, body) => h("button.text", { onclick: () => tell(body).then(again) }, label);
  if (now.state === "error") return h("div.pill", { role: "alert" }, icon("ai"), h("span.long", {}, now.error), act("もう一度", { again: 1 }), act("閉じる", {}));
  if (now.state !== "run" && now.state !== "ready") return null;
  const s = Math.max(0, Math.round((Date.now() - since) / 1000));
  return h("div.pill", { role: "status" }, icon("ai"), h("span", {}, now.state === "ready" ? "まとめを並べています" : now.notes ? "会議をまとめています" : "会議の記録を読んでいます"),
    h("b.clock", {}, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`), now.notes > 0 && h("small", {}, [`${now.notes}枚`, now.section].filter(Boolean).join("　")), act("やめる", {}));
}
export const busy = () => now.state === "run" || now.state === "ready";
