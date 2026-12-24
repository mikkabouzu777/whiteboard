// ボードの中身。変更はまず手元に当て、すぐ送る。ほかの人の変更は、自分がまだ送り終えていない所だけ後回しにする。
import { DERIVED, layoutMind } from "./mind.js";
import { lineGeo } from "./route.js";

const LAYER = { frame: 0, comment: 2 };

function put(it, k, v) {
  const i = k.indexOf("/");
  if (i < 0) { if (v == null) delete it[k]; else it[k] = v; return; }
  const name = k.slice(0, i), sub = k.slice(i + 1), m = { ...it[name] };
  if (v == null) delete m[sub]; else m[sub] = v;
  it[name] = m;
}
const read = (it, k) => { const i = k.indexOf("/"); return (i < 0 ? it?.[k] : it?.[k.slice(0, i)]?.[k.slice(i + 1)]) ?? null; };
/** 計算で決まる項目を除いた、保存する形。 */
export function clean(it) {
  const { id, ...o } = it;
  if (o.type === "mind") { for (const k of DERIVED) delete o[k]; delete o.w; delete o.h; if (o.up) { delete o.x; delete o.y; } }
  return o;
}

/** 部品が消えるときに、付いていた線・コメント・枝を、その場に残すための変更。 */
export function loosen(gone, items) {
  const get = id => items.get(id), ops = [];
  for (const it of items.values()) {
    if (gone.has(it.id)) continue;
    if (it.type === "line" && (gone.has(it.a?.id) || gone.has(it.b?.id))) {
      const g = lineGeo(it, get), p = {};
      if (gone.has(it.a?.id)) p.a = { x: g.p.x, y: g.p.y };
      if (gone.has(it.b?.id)) p.b = { x: g.q.x, y: g.q.y };
      ops.push([it.id, p]);
    } else if (it.type === "comment" && gone.has(it.on)) {
      const o = get(it.on);
      if (o) ops.push([it.id, { on: null, x: o.x + (it.u ?? 1) * o.w, y: o.y + (it.v ?? 0) * o.h }]);
    } else if (it.type === "mind" && gone.has(it.up)) ops.push([it.id, { up: null, side: null, ord: null, x: it.x ?? 0, y: it.y ?? 0 }]);
  }
  return ops;
}

export class Store {
  constructor() {
    this.items = new Map(); this.watch = new Set(); this.send = null; this.n = 0;
    this.outbox = new Map(); this.pending = []; this.undos = []; this.redos = []; this.txn = null; this.timer = 0;
  }
  get = id => this.items.get(id);
  get meta() { return this.items.get("meta") || {}; }
  /** 奥から手前の順。 */
  get sorted() {
    return this._sorted ??= [...this.items.values()].filter(i => i.type !== "meta" && !i.hid)
      .sort((a, b) => (LAYER[a.type] ?? 1) - (LAYER[b.type] ?? 1) || (a.z || 0) - (b.z || 0) || (a.id < b.id ? -1 : 1));
  }
  top() { let z = 0; for (const i of this.items.values()) if (i.z > z) z = i.z; return z + 1; }
  bottom() { let z = 0; for (const i of this.items.values()) if (i.z < z) z = i.z; return z - 1; }

  #apply(ops) {
    let mind = false;
    for (const [id, p] of ops) {
      const old = this.items.get(id);
      if (p === null) { if (old?.type === "mind") mind = true; this.items.delete(id); continue; }
      let it;
      if (p.$new) { it = { ...p, id }; delete it.$new; }
      else { if (!old) continue; it = { ...old }; for (const k in p) put(it, k, p[k]); }
      if (it.type === "mind") mind = true;
      this.items.set(id, it);
    }
    if (mind) layoutMind(this.items);
    this._sorted = null;
  }
  #tell(info) { for (const f of this.watch) f(info); }

  /** same：前と同じアプリにつながり直した。受け取り済みの分は向こうにあるので、送り直さない。 */
  load(items, same = false) {
    if (same) this.pending = this.pending.filter(b => !b.got);
    this.items = new Map(Object.entries(items).map(([id, it]) => [id, { ...it, id }]));
    this._sorted = null;
    const again = [...this.pending.map(b => b.ops), [...this.outbox]];
    this.#apply([]); layoutMind(this.items);
    for (const ops of again) this.#apply(ops);
    const waiting = this.pending; this.pending = [];
    for (const b of waiting) this.#post(b.ops);
    this.#tell({ all: true });
  }

  // ---- 自分の変更 ----
  /** ひと続きの操作の始まりと終わり。間の変更は、1回の「元に戻す」で戻る。 */
  begin() { if (this.txn) this.commit(); return this.txn = new Map(); }
  /** 変わった所があれば履歴に積んで、true を返す。 */
  commit() {
    const t = this.txn; this.txn = null;
    if (!t?.size) return false;
    const back = [], forth = [];
    for (const [id, r] of t) {
      const now = this.items.get(id);
      if (!r.had && !now) continue;
      if (!r.had) { back.push([id, null]); forth.push([id, { $new: 1, ...clean(now) }]); }
      else if (!now) { back.push([id, { $new: 1, ...clean(r.had) }, r.had]); forth.push([id, null]); }
      else {
        const a = {}, b = {};
        for (const k of r.keys) { const o = read(r.had, k), n = read(now, k); if (JSON.stringify(o) !== JSON.stringify(n)) { a[k] = o; b[k] = n; } }
        if (Object.keys(a).length) { back.push([id, a]); forth.push([id, b]); }
      }
    }
    if (!back.length) return false;
    this.undos.push([back, forth]); if (this.undos.length > 300) this.undos.shift();
    this.redos = [];
    this.#tell({ history: true });
    return true;
  }
  /** 操作をやめて、始める前に戻す。何も変えていなければ、何もしない。 */
  abort() {
    const redos = this.redos;
    if (this.commit()) this.change(this.#fit(this.undos.pop()[0]), { history: false });
    this.redos = redos;
    this.#tell({ history: true });
  }
  /** 前の操作を忘れる。別の版に入れ替わったあとに、前の版への取り消しを当てないため。 */
  forget() { this.commit(); this.undos = []; this.redos = []; this.#tell({ history: true }); }
  /** ops は [番号, 変える項目 | null（消す）]。新しい部品には $new を付ける。 */
  change(ops, { history = true } = {}) {
    if (!ops.length || this.readonly) return;
    const single = history && !this.txn;
    if (single) this.txn = new Map();
    if (history) for (const [id, p] of ops) {
      let r = this.txn.get(id);
      if (!r) this.txn.set(id, r = { had: this.items.get(id), keys: new Set() });
      if (p) for (const k in p) if (k !== "$new") r.keys.add(k);
      if (p?.$new && this.items.has(id)) for (const k in clean(this.items.get(id))) r.keys.add(k);  // 丸ごと入れ替えると消える項目も、戻せるように
    }
    this.#apply(ops);
    for (const [id, p] of ops) {
      const o = this.outbox.get(id);
      if (p === null || p.$new) this.outbox.set(id, p);
      else if (o === null) continue;
      else if (o?.$new) { const n = { ...o }; for (const k in p) put(n, k, p[k]); this.outbox.set(id, n); }
      else this.outbox.set(id, { ...o, ...p });
    }
    this.timer ||= setTimeout(() => this.flush(), 40);
    if (single) this.commit();
    this.#tell({ ids: ops.map(o => o[0]) });
  }
  flush() {
    clearTimeout(this.timer); this.timer = 0;
    if (!this.outbox.size) return;
    const ops = [...this.outbox]; this.outbox = new Map();
    this.#post(ops);
  }
  #post(ops) { const n = ++this.n; this.pending.push({ n, ops }); this.send?.({ t: "ops", n, ops }); }
  ack(n) { for (const b of this.pending) if (b.n <= n) b.got = true; }
  kept(n) { this.pending = this.pending.filter(b => b.n > n); }
  get saved() { return !this.pending.length && !this.outbox.size; }

  step(from, to, i) {
    if (this.txn) this.commit();
    const h = this[from].pop();
    if (!h) return null;
    this[to].push(h);
    const ops = this.#fit(h[i]);
    this.change(ops, { history: false });
    this.#tell({ history: true });
    return h[i].filter(o => o[1]).map(o => o[0]);
  }
  /** 取り消しの内容を、いまのボードに合わせる。その間に、ほかの人が消したり、つないだりしていることがある。 */
  #fit(ops) {
    const made = new Set(ops.filter(o => o[1]?.$new).map(o => o[0])), gone = new Set(ops.filter(o => !o[1] && this.items.has(o[0])).map(o => o[0]));
    const there = id => made.has(id) || this.items.has(id) && !gone.has(id), out = loosen(gone, this.items);
    for (const [id, p, was] of ops) {
      if (p === null) { if (gone.has(id)) out.push([id, null]); continue; }
      if (!p.$new && !this.items.has(id)) continue;
      if (p.up && !there(p.up)) {  // 親が消えていたら、枝は独立させる
        const { up, side, ord, ...o } = p;
        if (p.$new) out.push([id, { ...o, x: was?.x ?? 0, y: was?.y ?? 0 }]); else if (Object.keys(o).length) out.push([id, o]);
      } else out.push([id, p]);
    }
    return out;
  }
  undo() { return this.step("undos", "redos", 0); }
  redo() { return this.step("redos", "undos", 1); }

  // ---- ほかの人の変更 ----
  #mine(id) {
    const keys = new Set();
    for (const ops of [...this.pending.filter(b => !b.got).map(b => b.ops), [...this.outbox]]) for (const [i, p] of ops) if (i === id) {
      if (p === null || p.$new) return true;
      for (const k in p) keys.add(k);
    }
    return keys.size ? keys : null;
  }
  remote(ops) {
    const take = [];
    for (const [id, p] of ops) {
      const m = this.#mine(id);
      if (m === true) continue;
      if (p === null || p.$new || !m) { take.push([id, p]); continue; }
      const q = {};
      for (const k in p) if (!m.has(k)) q[k] = p[k];
      if (Object.keys(q).length) take.push([id, q]);
    }
    this.#apply(take);
    this.#tell({ ids: take.map(o => o[0]), remote: true });
  }
}
