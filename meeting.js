// 「会議から作る」の面。一覧からも、ボードのAIの面からも開く。整理そのものはアプリが進め、並べるのは place.js。
import { api, dialog, h, toast } from "./util.js";

/** 会議を選ぶか文章を貼って、まとめを頼む。始まったら、並べるボードの番号を返す。やめたら null。 */
export async function fromMeeting(board = "") {
  let list = [], refs = { on: true }, from = null;
  try { [list, refs, from] = await Promise.all([api("/api/meetings"), api("/api/refs"), board ? api(`/api/boards/${board}/making`).then(d => d.from) : null]); }
  catch (e) { toast(e.message, { warn: 1 }); return null; }
  const same = from && !from.meeting;  // 前に貼った文章から作ってある
  const pick = h("select", { "aria-label": "もとにする物", onchange: show }, same && h("option", { value: "same" }, "前に貼った文章"), list.map(m => h("option", { value: m.id }, `${m.title}（${m.when}）`)), h("option", { value: "" }, "文章を貼る"));
  const text = h("textarea", { rows: 7, placeholder: "議事録、メモ、文字起こしなどを貼る", "aria-label": "もとにする文章" });
  const note = h("textarea", { rows: 2, maxlength: 2000, placeholder: "例：予算の話を細かく／やることだけ", "aria-label": "頼みたいこと" });
  const box = h("div.group", {}, text), hint = h("p.hint", {});
  function show() {
    box.hidden = pick.value !== "";
    hint.textContent = `文字は Claude に送られます。${pick.value && pick.value !== "same" ? "会議中に撮ったスクショの画像は送らず、合う論点のそばに載せます。このボードを共有しているときは、相手にも見えます。" : ""}`;
  }
  const seek = h("input", { type: "checkbox", checked: refs.on && localStorage.noRefs !== "1" });
  if (same) pick.value = "same"; else if (from?.meeting && list.some(m => m.id === from.meeting)) pick.value = from.meeting;
  show();
  const ok = await dialog(from ? "会議のまとめを新しくする" : "会議から作る", h("div.ask", {},
    h("div.group.form", {}, h("label", {}, "もとにする物", pick)), box, h("h3", {}, "頼みたいこと（なくてもよい）"), h("div.group", {}, note),
    h("label.check", {}, seek, h("span", {}, "論点の参考資料を、ウェブで探す", h("small", {}, "会議の中身は出さず、名前を除いた短い問いだけで検索します。"))),
    from && h("p.hint", {}, "見出しと並びはなるべく残し、変わった所を書き直します。ボードで直した所があるときは、いまの版を消さずに右へ移します。"), hint),
  [["やめる", null], [from ? "新しくする" : "作る", () => { if (pick.value || text.value.trim()) return true; text.focus(); return false; }, "main"]]);
  if (!ok) return null;
  if (refs.on) localStorage.noRefs = seek.checked ? "" : "1";
  try { return (await api("/api/organize", { board, note: note.value, refs: seek.checked, ...(pick.value === "same" ? {} : pick.value ? { meeting: pick.value } : { text: text.value }) })).board; }
  catch (e) { toast(e.message, { warn: 1, ms: 9000 }); return null; }
}
