// アプリへの入口。同じPC・同じネットワークならそのまま、離れた人のページ（github.io）からは、招いた人のブラウザを通してつなぐ。
import { Relays, hex, rnd } from "./relay.js";
import { ICE, Pipe, VERSION, gather, onLost, pack, room, unpack } from "./rtc.js";
import { api, sleep } from "./util.js";

const site = document.documentElement.dataset.site;  // 公開用のページにだけ、取り次ぎの一覧が書いてある（site.py）
export const remote = site != null, cloud = false;  // cloud は、claude.ai に置いたページ（cloud.js）でだけ true
const [, at = "", key] = remote ? /^#([\w-]{1,40})\.([\w-]{20,80})$/.exec(location.hash) || [] : ["", location.pathname.split("/").pop()];
export const board = at, invited = !remote || !!key;
if (remote) addEventListener("hashchange", () => location.reload());

let line = null, opened = [];
/** 同時編集の線を引く。WebSocket と同じ形で使える。切れたわけは、onclose の why に入る。 */
export function dial() {
  if (!remote) return new WebSocket(`ws://${location.host}/ws/${board}`);
  return line = new Line();
}
const ready = () => line?.readyState === 1 ? line : new Promise(r => opened.push(r));

class Line {
  readyState = 0; onmessage = null; onclose = null; onslow = null;
  #pc = new RTCPeerConnection(ICE); #live; #files; #box; #asks = new Map(); #n = 0;
  constructor() { this.#call().catch(() => this.#end("lost")); }
  async #call() {
    const pc = this.#pc, r = await room(key), inbox = hex(rnd(16)), live = pc.createDataChannel("live"), files = pc.createDataChannel("files");
    let heard = false;
    this.#live = new Pipe(live, d => this.#take(d), 128 << 20);
    this.#files = new Pipe(files, d => { if (typeof d === "string") return; const [q, body] = unpack(d), a = this.#asks.get(q.id); this.#asks.delete(q.id); if (q.error) a?.no(Object.assign(new Error(q.error), { final: true })); else a?.ok([q, body]); }, 64 << 20);
    live.onopen = () => { this.readyState = 1; for (const f of opened.splice(0)) f(this); };
    live.onclose = files.onclose = () => this.#end("lost");
    onLost(pc, () => this.#end(this.readyState ? "lost" : "blocked"));
    this.#box = new Relays(site.split(" "), async (_, text) => {
      const m = await r.open(text);
      if (heard || !m || this.readyState === 3) return;
      if (m.k === "old") return this.#end("old");
      if (m.k !== "answer" || typeof m.sdp !== "string") return;
      heard = true;
      try { await pc.setRemoteDescription({ type: "answer", sdp: m.sdp }); } catch { return this.#end("lost"); }
      setTimeout(() => { if (!this.readyState) this.#end("blocked"); }, 20000);
    });
    this.#box.listen([inbox]);
    await pc.setLocalDescription(); await gather(pc);
    const offer = await r.seal({ k: "offer", v: VERSION, re: inbox, sdp: pc.localDescription.sdp });
    // 取り次ぎは伝言を残さない。相手がちょうど開き直している間かもしれないので、少しずつ間をあけて呼ぶ
    for (const ms of [2000, 3000, 5000, 7000]) { if (heard || this.readyState === 3) return; this.#box.publish(r.topic, offer); await sleep(ms); if (!heard) this.onslow?.(this.#box.up ? "away" : "net"); }
    if (!heard) this.#end(this.#box.up ? "away" : "net");
  }
  #take(d) {
    if (typeof d !== "string") return;
    if (d.startsWith('{"t":"closed"')) return this.#end("lost", JSON.parse(d).code);
    this.#box?.close(); this.onmessage?.({ data: d });
  }
  #end(why, code = 1006) {
    if (this.readyState === 3) return;
    this.readyState = 3; this.#box?.close(); this.#pc.close();
    for (const a of this.#asks.values()) a.no(new Error("つながりが切れました。"));
    this.onclose?.({ code, why });
  }
  send(d) { if (this.readyState === 1) this.#live.send(d); }
  close() { this.#end("lost"); }
  ask(q, body) { return new Promise((ok, no) => { if (this.readyState !== 1) return no(new Error("つながりが切れました。")); const id = ++this.#n; this.#asks.set(id, { ok, no }); this.#files.send(pack({ ...q, id }, body)); }); }
}

/** 画像を入れて、{src} を返す。 */
export async function upload(blob) {
  if (!remote) return api(`/api/boards/${board}/files`, blob);
  if (blob.size > 40 << 20) throw new Error("ファイルが大きすぎます。");
  const [q] = await (await ready()).ask({ put: 1 }, new Uint8Array(await blob.arrayBuffer()));
  return { src: q.src };
}
const urls = new Map();
/** 画像の番地。離れた人には、招いた人から受け取った写しの番地を返す。 */
export function url(src) {
  if (!remote) return src;
  if (!urls.has(src)) { const p = fetchFar(src); urls.set(src, p); p.catch(() => urls.delete(src)); }
  return urls.get(src);
}
async function fetchFar(src) {
  for (;;) try {
    const [q, b] = await (await ready()).ask({ get: src.split("/").pop() });
    return URL.createObjectURL(new Blob([b], { type: /^image\/[\w.+-]+$/.test(q.type) ? q.type : "image/png" }));
  } catch (e) { if (e.final) throw e; await sleep(500); }  // 途中で切れただけなら、つながり直すのを待って、もう一度
}
