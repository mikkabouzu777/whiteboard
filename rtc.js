// 離れた2つのブラウザを、じかにつなぐための部品。どちらの側（招く側 host.js・招かれた側 net.js）も使う。
import { hex, rnd } from "./relay.js";

export const VERSION = 1;  // やりとりの形を変えたら上げる。公開したページと、手元のアプリの版が食い違ったときに気づくため
// 自分の番号が外からどう見えるかを教えてくれる所。中身は通らない
export const ICE = { iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }] };
const utf = new TextEncoder(), chars = new TextDecoder();

/** リンクの鍵から、宛先（取り次ぎに見えるのはこれだけ）と、連絡先を隠す暗号を作る。鍵を知らないと、読むことも、なりすますこともできない。 */
export async function room(key) {
  const h = async what => new Uint8Array(await crypto.subtle.digest("SHA-256", utf.encode(`whiteboard/${what}/${key}`)));
  const aes = await crypto.subtle.importKey("raw", await h("seal"), "AES-GCM", false, ["encrypt", "decrypt"]);
  return {
    topic: hex(await h("topic")).slice(0, 32),
    async seal(o) {
      const iv = rnd(12), b = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, utf.encode(JSON.stringify(o))));
      return btoa(String.fromCharCode(...iv, ...b));
    },
    async open(s) {
      try {
        const b = Uint8Array.from(atob(s), c => c.charCodeAt(0));
        return JSON.parse(chars.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, aes, b.subarray(12))));
      } catch { return null; }
    },
  };
}

/** 自分の連絡先が出そろうまで待つ。外から見える番号が分かれば、あとは少しだけ待って先へ進む。 */
export const gather = pc => new Promise(done => {
  if (pc.iceGatheringState === "complete") return done();
  let t = setTimeout(done, 3000);
  pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") done(); });
  pc.addEventListener("icecandidate", e => { if (e.candidate?.type === "srflx") { clearTimeout(t); t = setTimeout(done, 400); } });
});

const CHUNK = 60000, HIGH = 1 << 20;
/** 線1本の上で、大きさを気にせず文字やバイト列を順番に送る。細かく分けて送り、相手側で組み立てる。 */
export class Pipe {
  #dc; #queue = []; #at = 0; #parts = []; #got = 0; #calm = null;
  waiting = 0;
  constructor(dc, take, max) {
    this.#dc = dc; dc.binaryType = "arraybuffer"; dc.bufferedAmountLowThreshold = HIGH / 4;
    dc.addEventListener("bufferedamountlow", () => this.#pump());
    dc.addEventListener("open", () => this.#pump());
    dc.addEventListener("close", () => this.#calm?.());
    dc.addEventListener("message", e => {
      if (!(e.data instanceof ArrayBuffer) || !e.data.byteLength) return;
      const b = new Uint8Array(e.data), body = b.subarray(1);
      if ((this.#got += body.length) > max) return dc.close();
      this.#parts.push(body);
      if (!(b[0] & 1)) return;
      const all = new Uint8Array(this.#got); let at = 0;
      for (const p of this.#parts) { all.set(p, at); at += p.length; }
      this.#parts = []; this.#got = 0;
      take(b[0] & 2 ? chars.decode(all) : all);
    });
  }
  send(d) { const text = typeof d === "string", b = text ? utf.encode(d) : d; this.#queue.push([b, text]); this.waiting += b.length; this.#pump(); }
  #pump() {
    while (this.#queue.length && this.#dc.readyState === "open" && this.#dc.bufferedAmount < HIGH) {
      const [b, text] = this.#queue[0], part = b.subarray(this.#at, this.#at + CHUNK), f = new Uint8Array(part.length + 1);
      this.#at += part.length; this.waiting -= part.length;
      const last = this.#at >= b.length;
      f[0] = (last ? 1 : 0) | (text ? 2 : 0); f.set(part, 1); this.#dc.send(f);
      if (last) { this.#queue.shift(); this.#at = 0; }
    }
    this.#calm?.();
  }
  /** 送り待ちが少なくなるまで待つ。線が切れていたら false。 */
  async calm(limit) {
    while (this.#dc.readyState === "open" && this.waiting > limit) await new Promise(r => { this.#calm = r; });
    return this.#dc.readyState === "open";
  }
}

/** 見出し（JSON）とバイト列を、1つにまとめる・ほどく。画像のやりとりに使う。 */
export function pack(head, body = new Uint8Array()) {
  const j = utf.encode(JSON.stringify(head)), b = new Uint8Array(4 + j.length + body.length);
  new DataView(b.buffer).setUint32(0, j.length); b.set(j, 4); b.set(body, 4 + j.length);
  return b;
}
export function unpack(b) {
  try { const n = new DataView(b.buffer, b.byteOffset).getUint32(0); return [JSON.parse(chars.decode(b.subarray(4, 4 + n))), b.subarray(4 + n)]; } catch { return [{}, new Uint8Array()]; }
}

/** つながりが切れたときに1回だけ呼ぶ。一瞬の途切れは待つ。 */
export function onLost(pc, lost) {
  let t = 0;
  pc.addEventListener("connectionstatechange", () => {
    clearTimeout(t);
    if (["failed", "closed"].includes(pc.connectionState)) lost();
    else if (pc.connectionState === "disconnected") t = setTimeout(lost, 8000);
  });
}
