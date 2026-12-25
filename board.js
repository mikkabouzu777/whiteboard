// ボードの画面の起動。部品どうしをつなぎ、上の帯を作る。
import { $, api, btn, closePop, dialog, h, icon, menu, pop, refreshPop, toast } from "./util.js";
import { Store } from "./store.js";
import * as V from "./view.js";
import * as A from "./actions.js";
import * as edit from "./edit.js";
import { on, setTool } from "./input.js";
import * as bar from "./bar.js";
import * as side from "./side.js";
import { openWhy, syncWhy } from "./why.js";
import { openRefs, syncRefs } from "./refs.js";
import { justShut } from "./beside.js";
import * as meet from "./meet.js";
import { exportDialog, thumb } from "./export.js";
import { TEMPLATES } from "./templates.js";
import { cloud, remote } from "./net.js";

const { ui, dirty } = V, live = new Store();
V.setStore(live);

on.menu = (x, y) => pop("ctx", { left: x, top: y, right: x, bottom: y - 8, width: 0 }, () => menu(bar.itemMenu()), { cls: "ctx" });
on.tool = t => { bar.markTool(t); };
on.side = k => k === null ? side.hide() : side.show(k);
on.thread = side.openThread; on.newComment = side.newComment; on.card = side.cardDialog; on.crop = side.cropDialog; on.help = help; on.why = openWhy; on.refs = openRefs; on.shut = justShut;
on.export = () => exportDialog(meet.role === "owner");
edit.hooks.changed = (what, who) => {
  if (what === "locked") return toast("固定した部品です。右クリックから固定を外すと書けます。");
  if (what === "busy") return toast(`${who || "ほかの人"}さんが、いま書いています。`);
  meet.share(); bar.syncBar();
};
A.onSelect(() => { bar.syncBar(); meet.share(); side.syncAI(); });

let titled = "", soon = 0, drawn = 0;
function changed(info) {
  if (info.history) return bar.history();
  for (const id of ui.sel) if (!live.get(id)) ui.sel.delete(id);
  edit.fresh(); dirty(); bar.syncBar();
  if (info.all || info.ids?.includes("meta") || ui.vote?.on) {
    meet.center(); refreshPop();
    const t = live.meta.title || "";
    if (t !== titled) { titled = t; document.title = t || "ホワイトボード"; if (document.activeElement !== $("#title")) $("#title").value = t; width(); }
  }
  soon ||= setTimeout(() => { soon = 0; side.refresh(); syncWhy(); syncRefs(); mini(); }, 200);
  drawn = 0;
}
live.watch.add(changed);

// ---- 上の帯 ----
const title = $("#title"), width = () => { title.style.width = `${Math.min(320, Math.max(80, [...title.value].reduce((a, c) => a + (c > "\u2e80" ? 15.5 : 8.5), 18)))}px`; };
title.addEventListener("input", width);
title.addEventListener("change", () => live.change([["meta", { title: title.value.trim() || "名前のないボード" }]]));
title.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) title.blur(); });
$("#home").append(icon("home")); $("#menu").append(icon("dots"));
$("#home").addEventListener("click", async () => { await save(); location.href = "/"; });
if (!cloud) $("#share").addEventListener("click", e => meet.sharePop(e.currentTarget));  // claude.ai では、claude.ai の共有の面が開く
$("#menu").addEventListener("click", e => pop("menu", e.currentTarget, () => {
  const own = meet.role === "owner", ro = live.readonly;
  return menu([["search", "探す", () => side.show("search"), "Ctrl+F"], ["frame", "枠の一覧", () => side.show("frames")], ["comment", "コメントの一覧", () => side.show("comments")], cloud && ["people", "自分の名前", () => meet.askName()], own && ["history", "前の版", () => side.show("history")], "-",
    ["export", "書き出す", on.export], own && ["folder", "保存先を開く", () => api(`/api/boards/${A.board}/folder`, {}).catch(e => toast(e.message, { warn: 1 }))], !ro && ["grid", "背景", bar.bgDialog], "-",
    !ro && ["check", "全部選ぶ", () => A.select(live.sorted.filter(i => !i.locked && i.type !== "comment").map(i => i.id)), "Ctrl+A"], ["help", "使い方とキー", help, "?"]]);
}));
function acts() {
  const ro = live.readonly, b = (ic, n, f) => { const x = btn(ic, n, () => f(x)); return x; };
  $("#acts").replaceChildren(b("comment", "コメントの一覧", () => side.show("comments")), b("smile", "反応", meet.reactPop), ...(ro ? [] : [b("timer", "タイマー", meet.timerPop), b("vote", "投票", meet.votePop)]), b("play", "発表する", () => on.present("start")));
}
const zoom = h("button.zoom", { title: "100% にする", onclick: () => V.zoomAt(innerWidth / 2, innerHeight / 2, 1 / V.cam.z) });
$("#corner").append(btn("map", "全体の地図", () => { localStorage.mini = $("#mini").hidden ? 1 : ""; $("#mini").hidden = !localStorage.mini; mini(); }), btn("fit", "全体を見る（Shift+1）", () => V.fitAll()), btn("minus", "縮小", () => V.zoomAt(innerWidth / 2, innerHeight / 2, .8)), zoom, btn("more", "拡大", () => V.zoomAt(innerWidth / 2, innerHeight / 2, 1.25)), btn("help", "使い方とキー（?）", help));
V.onPaint(() => { const t = `${Math.round(V.cam.z * 100)}%`; if (zoom.textContent !== t) zoom.textContent = t; if (!$("#mini").hidden) mini.soon ||= setTimeout(() => { mini.soon = 0; mini(); }, 60); });

// ---- 全体の地図 ----
new ResizeObserver(() => document.body.style.setProperty("--rw", `${$("#right").offsetWidth}px`)).observe($("#right"));  // 狭い画面で、名前が右の並びに重ならないように
const mc = $("#mini"), M = { w: 220, h: 140 };
$("#mini").hidden = !localStorage.mini;
function mini() {
  if (mc.hidden) return;
  const k = devicePixelRatio || 1, x = mc.getContext("2d"), s = V.store;
  mc.width = M.w * k; mc.height = M.h * k;
  const v = V.viewBox(), all = V.everything(), r = V.union([v, all].filter(Boolean)), z = Math.min((M.w - 16) / r.w, (M.h - 16) / r.h), ox = (M.w - r.w * z) / 2 - r.x * z, oy = (M.h - r.h * z) / 2 - r.y * z;
  M.z = z; M.ox = ox; M.oy = oy;
  x.scale(k, k);
  for (const i of s.sorted) { if (i.type === "comment") continue; const b = V.box(i); x.fillStyle = i.type === "frame" ? "#fff" : i.type === "line" ? "rgba(0,0,0,.12)" : i.color || (i.fill && i.fill !== "none" ? i.fill : "#C7C7CC"); if (i.type === "line" && b.w > 0 && b.h > 0) continue; x.fillRect(b.x * z + ox, b.y * z + oy, Math.max(1, b.w * z), Math.max(1, b.h * z)); if (i.type === "frame" || i.fill === "#FFFFFF") { x.strokeStyle = "#C7C7CC"; x.lineWidth = .7; x.strokeRect(b.x * z + ox, b.y * z + oy, b.w * z, b.h * z); } }
  x.strokeStyle = "#007AFF"; x.lineWidth = 1.5; x.strokeRect(v.x * z + ox, v.y * z + oy, v.w * z, v.h * z);
}
const mapTo = e => { const b = mc.getBoundingClientRect(), v = V.viewBox(); on.free(); V.look((e.clientX - b.left - M.ox) / M.z - v.w / 2, (e.clientY - b.top - M.oy) / M.z - v.h / 2, V.cam.z); };
mc.addEventListener("pointerdown", e => { mc.setPointerCapture(e.pointerId); mapTo(e); });
mc.addEventListener("pointermove", e => { if (mc.hasPointerCapture(e.pointerId)) mapTo(e); });

$("#pick").addEventListener("change", e => { const f = [...e.target.files]; e.target.value = ""; if (f.length) A.addImages(f, A.middle()); });

function help() {
  const k = (n, ...l) => h("div", {}, h("h3", {}, n), h("dl", {}, l.map(([a, b]) => [h("dt", {}, a.split(" ").map(x => h("kbd", {}, x))), h("dd", {}, b)])));
  dialog("使い方とキー", h("div.help", {},
    matchMedia("(pointer: coarse)").matches && k("指で", ["押す", "選ぶ"], ["もう一度押す", "文字を書く"], ["外を押す", "書き終える"], ["1本でなぞる", "見る場所を動かす"], ["選んでからなぞる", "部品を動かす"], ["2本で広げる", "拡大・縮小"]),
    k("見る", ["ホイール", "拡大・縮小"], ["右ドラッグ", "動かす"], ["Space ドラッグ", "動かす"], ["Shift 1", "全体を見る"], ["Shift 2", "選んだ所を見る"], ["Ctrl 0", "100% にする"]),
    k("道具", ["V", "選ぶ"], ["N", "付箋"], ["T", "文字"], ["S", "図形"], ["L", "線"], ["P", "ペン"], ["M", "蛍光ペン"], ["E", "消しゴム"], ["F", "枠"], ["C", "コメント"], ["D", "カード"], ["K", "指し棒"]),
    k("書く", ["ダブルクリック", "付箋を置く・文字を直す"], ["Tab", "隣に続きを作る"], ["右下の ⌄ を押す", "なぜそうなったかを開く"], ["本の印を押す", "参考資料を開く"], ["Enter", "枝を足す（マインドマップ）"], ["Esc", "書き終える"]),
    k("直す", ["Ctrl Z", "元に戻す"], ["Ctrl D", "複製"], ["Alt ドラッグ", "複製して動かす"], ["Ctrl G", "グループにする"], ["Ctrl K", "リンクを付ける"], ["]", "1つ手前へ"], ["[", "1つ奥へ"], ["Ctrl F", "探す"], ["Delete", "消す"])), [["閉じる", null, "main"]], "wide");
}

// ---- 起動 ----
async function save() {  // 一覧に出す絵を新しくする
  edit.end(); live.flush();
  if (meet.role === "owner" && !drawn) { drawn = 1; try { await thumb(); } catch { /* 絵がなくても困らない */ } }
}
setInterval(() => { if (!drawn && live.saved && !ui.drag && !ui.edit && live.items.size > 1) save(); }, 20000);
document.addEventListener("visibilitychange", () => { if (document.hidden && !ui.edit) save(); });

let first = true;
meet.connect(live, m => {
  document.body.classList.toggle("guest", m.role !== "owner"); document.body.classList.toggle("readonly", live.readonly);
  title.readOnly = live.readonly; $("#undo").hidden = live.readonly;
  bar.buildTools(); bar.markTool(ui.tool); acts(); bar.resetBar(); drawn = 1;
  if (cloud) { if (first) toast("見るだけの表示です。"); }
  else if (m.role !== "owner") { $("#share").textContent = "名前"; $("#share").classList.remove("main"); } else if (first) { meet.watchShare(); import("./host.js"); }
  if (!first) return;
  first = false;
  V.fitAll({ ms: 0 }); dirty();
  const t = TEMPLATES.find(x => `#${x[0]}` === location.hash);
  if (location.hash && !remote) history.replaceState(null, "", location.pathname + location.search);
  if (t && live.items.size <= 1) { bar.drop(t[3](), { select: false }); live.undos.length = 0; bar.history(); }
  if (m.role !== "owner" && !A.me.name && !cloud) meet.askName(true);
}, () => { document.body.classList.add("readonly"); title.readOnly = true; $("#undo").hidden = true; setTool("select"); bar.buildTools(); bar.markTool(ui.tool); acts(); bar.resetBar(); });
document.fonts?.ready.then(() => dirty());
if (new URLSearchParams(location.search).has("debug")) window.wb = { store: live, V, A, ui, edit, bar, side, meet, setTool, closePop };
