// 部品に持たせる「参考資料」。ふだんは、本の印と件数だけを出しておき、押すと一覧が開く。自分で足すことも、ウェブで探してもらうこともできる。
// 1件は refs の中の { t: 題, u: 番地, n: 分かること, o: 並び順 }。探すときの言葉は ask。
import { api, btn, closePop, cut, h, icon, popKey, toast, uid } from "./util.js";
import { board, me } from "./actions.js";
import { beside } from "./beside.js";
import { refsOf } from "./draw.js";
import { on } from "./input.js";
import { cloud } from "./net.js";
import { store } from "./view.js";

const web = u => /^https?:\/\//.test(u);
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const mine = () => on.role() === "owner" && !cloud && !store.readonly;

// ---- 探してもらう ----
let now = { on: false }, since = 0, render = null, here = null;
/** 選んだ部品の参考資料を探し始める。words を渡すとその言葉で、空なら文から考えて探す。 */
export async function findRefs(ids, words = null) {
  store.flush();
  try { const { n } = await api(`/api/boards/${board}/refs`, { ids, words }); if (n < ids.length) toast(`一度に探せるのは${n}枚までなので、先の${n}枚を探しています。`); }
  catch (e) { toast(e.message, { warn: 1 }); }
}
export function finding(m) {
  now = m; since = Date.now() - (m.sec || 0) * 1000;
  if (m.error) toast(m.error, { warn: 1, ms: 9000 });
  else if (m.got != null) toast(m.got ? `参考資料を${m.got}件見つけました。本の印を押すと読めます。${m.part ? "一部は探せませんでした。" : ""}` : "役に立ちそうな参考資料は、見つかりませんでした。言葉を変えると見つかるかもしれません。", { ms: 9000 });
  if (popKey() === "refs" && !busy()) render?.();
}
export const searching = () => now.on;
export function refsPill(again) {
  if (!now.on) return null;
  const s = Math.max(0, Math.round((Date.now() - since) / 1000));
  return h("div.pill", { role: "status" }, icon("refs"), h("span", {}, "参考資料を探しています"), h("b.clock", {}, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`), h("button.text", { onclick: () => api(`/api/boards/${board}/refs`, { stop: 1 }).then(again, e => toast(e.message, { warn: 1 })) }, "やめる"));
}

// ---- 一覧の面 ----
let adding = false;
const busy = () => adding || !!document.activeElement?.closest?.(".pop.refs input");
export function openRefs(id, add = false) {
  if (!store.get(id) || add && store.readonly) return;
  closePop(); adding = add; here = id;
  const form = () => {
    const f = (ph, p) => h("input", { placeholder: ph, "aria-label": ph, maxlength: 1500, onkeydown(e) { if (e.key === "Enter" && !e.isComposing) keep(); }, ...p });
    const u = f("https://", { "data-focus": 1, inputmode: "url", "aria-label": "番地" }), t = f("題（なくてもよい）", { maxlength: 60 }), n = f("分かること（なくてもよい）", { maxlength: 160 });
    const keep = () => {
      const v = u.value.trim(), url = v && !/^[a-z]+:/i.test(v) ? `https://${v}` : v;
      if (!web(url) || !host(url) || /\s/.test(v) || v !== url && !v.includes(".")) { toast("https:// から始まる番地を入れてください。", { warn: 1 }); return u.focus(); }
      store.change([[id, { [`refs/${uid()}`]: { t: cut(t.value.trim(), 60) || host(url), u: url, n: cut(n.value.trim(), 160), o: Date.now(), by: me.name || "名前なし" } }]]); adding = false; show();
    };
    return [h("div.group", {}, u), h("div.group", {}, t), h("div.group", {}, n), h("div.end", {}, h("button.btn.small", { onclick() { adding = false; refsOf(store.get(id)).length || mine() ? show() : closePop(); } }, "やめる"), h("button.btn.small.main", { onclick: keep }, "足す"))];
  };
  const seek = it => {
    const q = h("input", { value: it.ask || "", placeholder: "調べること（空なら、文から考えます）", "aria-label": "調べること", maxlength: 80, onkeydown(e) { if (e.key === "Enter" && !e.isComposing) go(); } });
    const go = () => { q.blur(); findRefs([id], q.value.trim()); };
    return [h("div.group", {}, q), h("button.btn.wide", { disabled: now.on, onclick: go }, icon("search"), h("span", {}, now.on ? "探しています" : "ウェブで探す")), h("p.hint", {}, "この言葉は、そのままウェブの検索に使います。空なら、文を Claude に送り、名前を除いた短い問いを作ります。")];
  };
  const build = () => {
    const it = store.get(id), l = refsOf(it), edit = !store.readonly;
    return [h("div.top", {}, h("h3", {}, "参考資料"), edit && !adding && btn("more", "資料を足す", () => { adding = true; show(); })),
      l.length > 0 && h("ul.reflist", {}, l.map(([k, r]) => h("li", {}, h("div", {}, h("a", { href: r.u, target: "_blank", rel: "noopener noreferrer" }, String(r.t || host(r.u))), r.n && h("p", {}, String(r.n)), h("small", {}, host(r.u))), edit && btn("trash", "この資料を消す", () => { store.change([[id, { [`refs/${k}`]: null }]]); })))),
      adding ? form() : mine() ? seek(it) : it.ask && h("small", {}, `探した言葉：${it.ask}`)];
  };
  const show = render = beside("refs", id, build, { cls: "refs", busy, onclose() { adding = false; render = null; here = null; } });
}
/** ほかの人が足した、見つかった、部品が消えた。書いている途中なら、そのまま続ける。 */
export function syncRefs() {
  if (popKey() !== "refs") return;
  const it = store.get(here);
  if (!it || !refsOf(it).length && !adding && !mine()) return closePop("refs");
  if (!busy()) render?.();
}
