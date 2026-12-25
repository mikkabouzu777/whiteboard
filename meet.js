// ほかの人とつながる所。同時編集・だれがいるか・ついていく・タイマー・投票・発表・反応。
import { $, api, btn, closePop, dialog, h, icon, menu, pop, refreshPop, toast, uid } from "./util.js";
import * as A from "./actions.js";
import * as edit from "./edit.js";
import { beam, on, setTool } from "./input.js";
import { emojis } from "./bar.js";
import { frames } from "./export.js";
import { face } from "./side.js";
import { PEOPLE } from "./shapes.js";
import { cloud, dial, invited, remote } from "./net.js";
import { busy, making, pill, place } from "./place.js";
import { finding, refsPill, searching } from "./refs.js";
import { cam, dirty, goto, onMove, onPaint, store, toScreen, ui, viewBox } from "./view.js";

let ws = null, wait = 500, cid = "", boot = "", live = null, dead = false, last = {}, skew = 0;
export let role = remote ? "view" : "owner";
on.role = () => role;
export const now = () => Date.now() + skew;
A.me.color = PEOPLE[[...A.me.uid].reduce((a, c) => a + c.charCodeAt(0), 0) % PEOPLE.length];
ui.uid = A.me.uid;

const say = m => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
export const cast = (k, d) => { if (ui.peers.size) say({ t: "eph", k, d }); };
export const hello = () => say({ t: "hello", name: A.me.name, uid: A.me.uid, color: A.me.color });

// 届いていない分を、このブラウザに残す。次にこのボードを書ける状態で開いたときに送る
const LEFT = `left-${A.board}`;
function keepLeft(all) {
  const ops = [...live.pending.filter(b => all || !b.got).map(b => b.ops), [...live.outbox]].flat();
  if (!ops.length) return false;
  try { localStorage[LEFT] = JSON.stringify(ops); return true; } catch { return false; }
}
let sent = false;
function sendLeft() {
  if (sent || live.readonly) return;
  sent = true;
  let ops = [];
  try { ops = JSON.parse(localStorage[LEFT] || "[]"); } catch { /* 読めなければ、あきらめる */ }
  if (!Array.isArray(ops) || !ops.length) return;
  live.change(ops, { history: false }); toast("前につながらなかった間に書いた分を、ボードに足しました。");
}
let gone = () => {};
function die(all) {
  edit.end(); dead = true;
  const kept = keepLeft(all);
  live.readonly = true; gone();
  state(kept ? "共有が終わりました。まだ届いていない分は、このブラウザに残してあります。新しいリンクで開くと、ボードに入ります。" : "共有が終わりました。続きを書くには、招いた人に新しいリンクをもらってください。");
}

let joined = false;
const WHY = {
  away: "招いた人のアプリが開いていないか、共有が終わっています。開くと、自動でつながります。",
  blocked: "このネットワークからは、直接つなげませんでした。スマホの回線など、別のネットワークで開いてみてください。",
  net: "インターネットにつながっていません。",
  old: "このページと、招いた人のアプリの版が違います。ページを開き直してもつながらないときは、招いた人に伝えてください。",
  lost: "つながりが切れました。つなぎ直しています。",
  slow: "ボードを読み込めていません。インターネットの接続を確かめてください。つながると、自動で開きます。",
};
const tell = why => `${WHY[why] || "アプリとつながっていません。"}${joined && !live.readonly ? "書いた物は手元に残っていて、つながると保存されます。" : ""}`;
/** つなぐ。切れたら間をあけてつなぎ直し、その間に書いた物は手元に持っておいて送り直す。 */
export function connect(s, ready, over) {
  live = s; s.send = say; gone = over;
  const go = () => {
    ws = dial();
    ws.onmessage = e => take(JSON.parse(e.data), ready);
    let slow = 0;
    ws.onslow = (why, sure) => { if (sure || ++slow > 1) state(tell(why)); };  // 返事がないまま数秒たったら、待たせているわけを先に出す
    ws.onclose = async e => {
      ui.peers.clear(); people(); dirty(2);
      if (e.code === 4003) return die(false);
      if (joined || e.why !== "lost") state(tell(e.why));
      // 招いた側がアプリを開き直すと、前のリンクは使えなくなる。待ってもつながらないので、そう伝える
      if (role !== "owner" && !remote) try { if ((await fetch(`/b/${A.board}`, { cache: "no-store", signal: AbortSignal.timeout(4000) })).status === 403) return die(true); } catch { /* まだ開いていない */ }
      setTimeout(go, wait); wait = Math.min(wait * 1.6, 5000);
    };
  };
  if (!invited) return state("招いた人から届いたリンクを、もう一度そのまま開いてください。");
  if (remote) state(cloud ? "ボードを開いています…" : "招いた人のホワイトボードに、つないでいます…");
  go();
  addEventListener("beforeunload", e => { s.flush(); if (!s.saved && !dead && ws.readyState !== 1 && !keepLeft(true)) e.preventDefault(); });
  // 離れた人の線は、閉じるときに送りかけの分が消える。つながっていたなら、アプリが受け取ったと言っていない分だけを残す
  addEventListener("pagehide", () => { const up = ws.readyState === 1; if (!s.saved && !dead && (remote || !up)) keepLeft(!up); if (remote) ws.close(); });
}
let trouble = false;
function state(text) {
  if (text !== null && remote && !joined) { document.body.classList.add("lobby"); $("#lobby").replaceChildren(h("h1", {}, "ホワイトボード"), h("p", {}, text)); return; }
  if (text === null) { if (!$("#state").dataset.net) return; delete $("#state").dataset.net; $("#state").hidden = true; return; } $("#state").dataset.net = 1; $("#state").replaceChildren(h("span", {}, text)); $("#state").hidden = false;
}
const warnSave = t => { trouble = t; t ? state("ディスクに保存できていません。空き容量と、保存先のフォルダを確認してください。") : state(null); };

function take(m, ready) {
  switch (m.t) {
    case "init":
      joined = true; document.body.classList.remove("lobby"); cid = m.cid; role = m.role; skew = m.now - Date.now(); wait = 500; live.readonly = role === "view";
      live.load(m.items, m.boot === boot); boot = m.boot; if (m.restored) live.forget(); sendLeft(); state(null); warnSave(m.trouble); hello(); ready?.(m); break;
    case "ops": live.remote(m.ops); break;
    case "ack": live.ack(m.n); break;
    case "kept": live.kept(m.n); if (live.saved && sent) delete localStorage[LEFT]; break;
    case "trouble": warnSave(m.on); break;
    case "people": {
      const old = new Set(ui.peers.keys()), next = new Map();
      for (const p of m.list) if (p.cid !== cid) next.set(p.cid, { ...ui.peers.get(p.cid), ...p, color: /^#[0-9A-Fa-f]{6}$/.test(p.color) ? p.color : "#8E8E93" });
      ui.peers = next; people(); dirty(2);
      if ([...next.keys()].some(k => !old.has(k))) { last = {}; share(); view(true); }
      if (following && !next.has(following)) follow(null);
      break;
    }
    case "eph": heard(m.from, m.k, m.d || {}); break;
    case "making": making(m); center(); break;
    case "plan": place(m); break;
    case "finding": finding(m); center(); break;
  }
}
const num = v => typeof v === "number" && isFinite(v);
function heard(from, k, d) {
  const p = ui.peers.get(from);
  if (!p) return;
  if (k === "cursor" && num(d.x) && num(d.y)) { p.x = d.x; p.y = d.y; p.cx ??= d.x; p.cy ??= d.y; dirty(2); }
  else if (k === "away") { p.x = p.cx = null; dirty(2); }
  else if (k === "state") { p.sel = Array.isArray(d.sel) ? d.sel.slice(0, 200).map(String) : []; p.edit = p.role === "view" ? null : d.edit; p.cell = d.cell; dirty(2); }
  else if (k === "view" && [d.x, d.y, d.w, d.h].every(num)) { p.view = d; if (following === from) goto(d, { full: true, pad: 0, max: 8, ms: 140, by: "follow" }); }
  else if (k === "laser" && num(d.x) && num(d.y)) { beam(from, d, p.color); p.x = d.x; p.y = d.y; }
  else if (k === "react") float(String(d.ch || "").slice(0, 8), p.name);
  else if (k === "summon" && p.role !== "view" && [d.x, d.y, d.w, d.h].every(num)) { goto(d, { full: true, pad: 0, max: 4 }); toast(`${p.name || "だれか"}さんが、みんなをここに呼びました。`); }
  else if (k === "present") { if (d.on) toast(`${p.name || "だれか"}さんが発表を始めました。`, { action: "ついていく", ms: 12000, run: () => follow(from) }); else if (following === from) follow(null); }
}
// ---- 自分の様子を伝える ----
let cur = null, curT = 0, viewT = 0;
on.emit = (k, d) => {
  if (k === "laser" || k === "away") return cast(k, d);
  cur = d; curT ||= setTimeout(() => { curT = 0; cast("cursor", { x: Math.round(cur.x), y: Math.round(cur.y) }); }, 45);
};
export function share() { const d = { sel: [...ui.sel].slice(0, 200), edit: ui.edit, cell: ui.cell }, s = JSON.stringify(d); if (s !== last.state) { last.state = s; cast("state", d); } }
const view = force => { const send = () => { viewT = 0; cast("view", viewBox()); }; if (force) send(); else viewT ||= setTimeout(send, 90); };
onMove.push(by => { if (by !== "follow") view(); });

// ---- 相手の矢印 ----
const layer = $("#cursors"), marks = new Map();
onPaint(() => {
  let more = false;
  for (const [id, p] of ui.peers) {
    if (p.x == null || ui.frame) continue;
    let m = marks.get(id);
    if (!m) { m = h("div.cursor", {}, icon(""), h("b")); m.firstChild.innerHTML = '<svg viewBox="0 0 20 20"><path d="M3 2.5 16.5 9 10.3 10.8 7.8 16.8z"/></svg>'; layer.append(m); marks.set(id, m); }
    p.cx += (p.x - p.cx) * .4; p.cy += (p.y - p.cy) * .4;
    if (Math.abs(p.x - p.cx) + Math.abs(p.y - p.cy) > .5) more = true;
    const s = toScreen(p.cx, p.cy);
    m.style.transform = `translate(${s.x}px,${s.y}px)`; m.style.setProperty("--c", p.color);
    const n = p.name || "名前なし"; if (m.lastChild.textContent !== n) m.lastChild.textContent = n;
  }
  for (const [id, m] of marks) if (ui.peers.get(id)?.x == null || ui.frame) { m.remove(); marks.delete(id); }
  if (more) requestAnimationFrame(() => dirty(2));
});

// ---- だれがいるか ----
let following = null;
export function people() {
  const l = [...ui.peers.values()];
  $("#people").replaceChildren(...l.slice(0, 5).map(p => h("button", { title: `${p.name || "名前なし"}さんについていく`, "aria-pressed": String(following === p.cid), onclick: () => follow(following === p.cid ? null : p.cid) }, face(p))), l.length > 5 ? h("span.hint", {}, `+${l.length - 5}`) : "",
    l.length && !store?.readonly ? btn("people", "みんなをここに呼ぶ", () => { cast("summon", viewBox()); toast("みんなの画面を、ここに動かしました。"); }) : "");
}
export function follow(id) {
  following = id; const p = ui.peers.get(id);
  document.body.classList.toggle("following", !!p); document.body.style.setProperty("--follow", p?.color || "transparent"); people();
  if (p) { toast(`${p.name || "相手"}さんの画面についていきます。自分で動かすと外れます。`); if (p.view) goto(p.view, { full: true, pad: 0, max: 8, by: "follow" }); }
}
on.free = () => { if (following) { follow(null); } };

// ---- 共有 ----
export async function askName(first) {
  const f = h("input", { value: A.me.name, maxlength: 20, placeholder: "名前", "aria-label": "名前", autocomplete: "nickname" });
  await dialog(first ? "名前を入れてください" : "名前", h("div", {}, h("div.group", {}, f), h("p.hint", {}, "コメントと、矢印の横に出ます。")), [["決定", true, "main"]]);
  A.me.name = f.value.trim().slice(0, 20); localStorage.name = A.me.name; hello();
}
let shared = null;
/** 招いている間は、ボタンの言葉で分かるようにする。 */
function mark(s) { shared = s; $("#share").textContent = s.remote?.on || s.lan.on ? "共有中" : "共有"; }
export const watchShare = () => api(`/api/boards/${A.board}/share`).then(mark, () => {});
export function sharePop(anchor) {
  const out = h("div"), name = h("input", { value: A.me.name, maxlength: 20, placeholder: "名前", "aria-label": "自分の名前", onchange(e) { A.me.name = e.target.value.trim(); localStorage.name = A.me.name; hello(); } });
  const copy = async (url, what) => { try { await navigator.clipboard.writeText(url); toast(`${what}リンクをコピーしました。`); } catch { toast("コピーできませんでした。リンクを選んでコピーしてください。", { warn: 1 }); } };
  const turn = (how, label, sub, now, hint) => [
    h("label.switch", {}, h("span", {}, h("b", {}, label), h("small", {}, sub)), h("input", { type: "checkbox", role: "switch", "aria-label": label, checked: now.on, async onchange(e) {
      e.target.disabled = true;
      try {
        const s = await api(`/api/boards/${A.board}/share`, { how, on: e.target.checked }); draw(s);
        if (how === "remote" && !await (await import("./host.js")).refresh()) toast("引き合わせの取り次ぎにつながりません。インターネットの接続を確認してください。", { warn: 1, ms: 9000 });
      } catch (x) { toast(x.message, { warn: 1 }); draw(shared); }
    } })),
    now.on && h("div.links", {}, h("button.btn", { onclick: () => copy(now.links.edit, "書ける") }, icon("link"), "書けるリンク"), h("button.btn", { onclick: () => copy(now.links.view, "見るだけの") }, icon("link"), "見るだけのリンク")),
    now.on && h("input.url", { readonly: true, value: now.links.edit, "aria-label": `${label}：書けるリンク`, onclick(e) { e.target.select(); } }),
    now.on && h("p.hint", {}, hint)];
  const draw = s => {
    mark(s);
    out.replaceChildren(...[s.remote && turn("remote", "離れた人を招く", "インターネット越しに、どこからでも", s.remote, "リンクを知っている人は、このボードだけを開けます。切り替えを戻すまで、同じリンクが使えます。つながるのは、このアプリの窓を開いている間だけです。"),
      s.remote && h("hr"), turn("lan", "同じネットワークの人を招く", "社内や家の、同じ Wi-Fi・LAN にいる人", s.lan, "切り替えを戻すか、アプリを終えると使えなくなります。Windows の確認が出たら、許可すると相手がつながります。")].flat(2).filter(Boolean));
  };
  pop("share", anchor, () => [h("div.group.form", {}, h("label", {}, "自分の名前", name)), role === "owner" && out], { side: "end", cls: "wide" });
  if (role === "owner") api(`/api/boards/${A.board}/share`).then(draw, e => toast(e.message, { warn: 1 }));
}

// ---- 真ん中の帯：タイマーと投票 ----
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
let rang = null, tick = 0, beat = 0;
function chime() {
  try { const c = new AudioContext(); [660, 880, 1175].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .18; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .7); o.connect(g).connect(c.destination); o.start(t); o.stop(t + .75); }); setTimeout(() => c.close(), 1800); } catch { /* 音が出せなくても、知らせは出る */ }
}
export function center() {
  clearTimeout(tick); clearTimeout(beat);
  const { timer: t, vote: v } = store.meta, out = [], set = p => store.change([["meta", p]], { history: false }), ro = store.readonly;
  ui.vote = v && typeof v === "object" ? v : null;
  if (t) {
    const left = t.stop != null ? t.stop : t.end - now(), over = left <= 0;
    if (over && t.stop == null && rang !== t.end) { if (left > -4000) { chime(); toast("時間になりました。", { ms: 8000 }); } rang = t.end; }
    out.push(h(`div.pill${over ? ".over" : ""}`, {}, icon("timer"), h("b.clock", { role: "timer" }, mmss(left)), !ro && [over ? "" : h("button.text", { onclick: () => set({ timer: t.stop != null ? { end: now() + t.stop } : { end: t.end, stop: left } }) }, t.stop != null ? "再開" : "止める"), h("button.text", { onclick: () => set({ timer: t.stop != null ? { ...t, stop: t.stop + 60000 } : { end: Math.max(t.end, now()) + 60000 } }) }, "+1分"), btn("close", "タイマーを消す", () => set({ timer: null }))]));
    if (t.stop == null && !over) tick = setTimeout(center, 250);
  }
  if (v?.on) out.push(h("div.pill", {}, icon("vote"), h("span", {}, "投票中　残り ", h("b.clock", {}, Math.max(0, v.per - A.usedVotes())), "票"), h("small", {}, "クリックで1票、Shift を押しながらで取り消し"), !ro && h("button.btn.small.main", { onclick() { set({ "vote/on": null }); on.side("votes"); } }, "終わる")));
  for (const p of [pill(center), refsPill(center)]) if (p) out.push(p);
  if (busy() || searching()) beat = setTimeout(center, 1000);
  $("#center").replaceChildren(...out);
}
export function timerPop(anchor) {
  const go = m => { closePop(); store.change([["meta", { timer: { end: now() + m * 60000 } }]], { history: false }); }, f = h("input.num", { type: "number", min: 1, max: 180, value: 15, "aria-label": "分" });
  pop("timer", anchor, () => [h("h3", {}, "タイマー"), h("div.quick", {}, [1, 3, 5, 10].map(m => h("button.btn", { onclick: () => go(m) }, `${m}分`))), h("div.row", {}, f, h("span", {}, "分"), h("button.btn.main", { onclick: () => go(Math.min(180, Math.max(1, +f.value || 5))) }, "始める"))], { side: "end" });
}
export function votePop(anchor) {
  if (ui.vote && !ui.vote.on) return on.side("votes");
  if (ui.vote?.on) return toast("投票中です。終わるには、上の「終わる」を押してください。");
  let per = 3;
  pop("vote", anchor, () => [h("h3", {}, "投票"), h("p.hint", {}, "1人が使える票の数。終わるまで、ほかの人の票は見えません。"), h("div.quick", {}, [1, 3, 5, 10].map(n => h("button.btn", { "aria-pressed": String(per === n), onclick() { per = n; refreshPop(); } }, `${n}票`))), h("button.btn.main.wide", { onclick() { closePop(); setTool("select"); A.select([]); store.change([["meta", { vote: { id: uid(), per, on: 1 } }]], { history: false }); } }, "投票を始める")], { side: "end" });
}

// ---- 反応 ----
function float(ch, name) {
  if (!ch) return;
  const e = h("div", { style: { left: `${40 + Math.random() * 20}%` } }, h("span", {}, ch), name && h("small", {}, name));
  $("#float").append(e); setTimeout(() => e.remove(), 2800);
}
export const reactPop = anchor => pop("react", anchor, () => [h("h3", {}, "みんなに見せる反応"), emojis(ch => { float(ch, A.me.name); cast("react", { ch }); })], { side: "end" });

// ---- 発表 ----
on.present = (how, id) => {
  const l = frames(), i = l.findIndex(f => f.id === ui.frame);
  if (how === "start") {
    if (!l.length) return toast("発表のページになる「枠」がありません。左の道具の「枠」で囲んでください。");
    edit.end(); closePop(); A.select([]); setTool("select"); on.side(null);
    document.body.classList.add("presenting"); document.documentElement.requestFullscreen?.().catch(() => {});
    cast("present", { on: 1 }); return page(id ? l.find(f => f.id === id) : l[0], l);
  }
  if (!ui.frame) return;
  if (how === "end" || how === "next" && i === l.length - 1) return stop();
  page(l[Math.max(0, how === "next" ? i + 1 : i - 1)], l);
};
function page(f, l) {
  if (!f) return stop();
  ui.frame = f.id; goto(f, { full: true, pad: 0, max: 8 });
  const i = l.indexOf(f);
  $("#show").hidden = false;
  $("#show").replaceChildren(btn("prev", "前へ", () => on.present("prev"), { disabled: i === 0 }), h("span", {}, `${i + 1} / ${l.length}`), btn("next", "次へ", () => on.present("next")), btn("laser", "指し棒（K）", () => { setTool(ui.tool === "laser" ? "select" : "laser"); page(f, l); }, { "aria-pressed": String(ui.tool === "laser") }), btn("close", "発表を終わる（Esc）", () => on.present("end")));
}
function stop() {
  const f = store.get(ui.frame); ui.frame = null; $("#show").hidden = true; document.body.classList.remove("presenting"); setTool("select"); cast("present", { on: 0 });
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (f) setTimeout(() => goto(f, { max: 1 }), 60); dirty();
}
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && ui.frame) stop(); });
addEventListener("resize", () => { const f = ui.frame && store?.get(ui.frame); if (f) goto(f, { full: true, pad: 0, max: 8, ms: 0 }); });
export { cam, menu };
