// 部品に付いた小さな印（経緯の下矢印・参考資料の本）から開く面。印に重ならない所に出し、見る場所が動いたら付いていく。開いているのは、その人の画面だけ。
import { closePop, floor, movePop, pop, popKey } from "./util.js";
import { MARKS } from "./draw.js";
import { box, cam, dirty, onPaint, store, toScreen, ui } from "./view.js";
import { around, spin } from "./route.js";

let face = null, now = null, shut = { key: null, at: 0 };
const spot = it => {  // 印の、画面での場所
  const b = MARKS[now.k].box(it, cam.z), p = spin(it.x + b.x + b.w / 2, it.y + b.y + b.h / 2, it.x + it.w / 2, it.y + it.h / 2, it.r), c = toScreen(p.x, p.y), w = b.w * cam.z, t = b.h * cam.z;
  return { left: c.x - w / 2, right: c.x + w / 2, top: c.y - t / 2, bottom: c.y + t / 2, width: w, height: t };
};
/** 上下の広い方に収まる高さで置く。 */
function settle(it) {
  const a = spot(it), room = Math.max(a.top, floor() - a.bottom) - 20;
  face.style.maxHeight = `${Math.max(140, Math.min(440, room))}px`;
  movePop(now.k, a);
}
/** いま押した指やマウスで閉じた印。同じ印を押したときに、開き直さないため。 */
export const justShut = e => shut.at >= e.timeStamp ? shut.key : null;
/** k は印の種類。busy() が true の間は、見えない所へ動いても閉じない（書いている途中）。中身を作り直す関数を返す。 */
export function beside(k, id, build, { cls = "", busy = () => false, onclose } = {}) {
  closePop();
  now = { k, id, busy }; if (k === "why") ui.why = id; dirty();
  face = pop(k, spot(store.get(id)), build, { cls, onclose() { onclose?.(); now = null; ui.why = null; shut = { key: k + id, at: performance.now() }; dirty(); } });
  settle(store.get(id));
  return () => { face.replaceChildren(...[build()].flat(9).filter(x => x != null && x !== false)); face.querySelector("[data-focus]")?.focus(); settle(store.get(id)); };
}
onPaint(() => {
  if (!now || popKey() !== now.k) return;
  const it = store.get(now.id); if (!it) return;
  const b = around(it), a = toScreen(b.x, b.y), z = toScreen(b.x + b.w, b.y + b.h);
  if (z.x < 0 || z.y < 0 || a.x > innerWidth || a.y > innerHeight) return !now.busy() && closePop(now.k);
  settle(it);
});
