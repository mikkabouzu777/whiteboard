// 引き合わせ。離れた2つのブラウザが、最初に連絡先を渡し合うための所。
// Nostr という公開の取り次ぎを、いくつか同時に使う（どれかが止まっていても届く）。送るのは、読まれても困らない暗号文だけで、
// 取り次ぎに残らない種類（20000番台）にしている。中身の確かめは rtc.js の鍵でするので、届いた署名は見ない。
const KIND = 24811, P = 2n ** 256n - 2n ** 32n - 977n, N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
const G = [0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n, 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n];

export const rnd = n => crypto.getRandomValues(new Uint8Array(n));
export const hex = b => [...b].map(x => x.toString(16).padStart(2, "0")).join("");
const utf = s => new TextEncoder().encode(s), sha = async (...a) => new Uint8Array(await crypto.subtle.digest("SHA-256", await new Blob(a).arrayBuffer()));

// ---- 取り次ぎが求める署名（BIP340）。鍵は開くたびに作る使い捨て ----
const mod = (a, n = P) => (a % n + n) % n, big = b => BigInt(`0x${hex(b)}`), b32 = n => new Uint8Array(n.toString(16).padStart(64, "0").match(/../g).map(x => parseInt(x, 16)));
function inv(a) { let [x, y, u, v] = [mod(a), P, 1n, 0n]; while (x > 1n) { const q = y / x; [y, x] = [x, y % x]; [v, u] = [u, v - q * u]; } return mod(u); }
function add(a, b) {
  if (!a || !b) return a || b;
  if (a[0] === b[0] && a[1] !== b[1]) return null;
  const l = a[0] === b[0] ? mod(3n * a[0] * a[0] * inv(2n * a[1])) : mod((b[1] - a[1]) * inv(b[0] - a[0])), x = mod(l * l - a[0] - b[0]);
  return [x, mod(l * (a[0] - x) - a[1])];
}
function mul(k) { let r = null; for (let q = G; k; k >>= 1n, q = add(q, q)) if (k & 1n) r = add(r, q); return r; }
const tagged = async (name, ...a) => { const t = await sha(utf(name)); return sha(t, t, ...a); };
async function sign(msg, d0) {
  const Q = mul(d0), d = Q[1] & 1n ? N - d0 : d0, k0 = mod(big(await tagged("BIP0340/nonce", b32(d ^ big(await tagged("BIP0340/aux", rnd(32)))), b32(Q[0]), msg)), N);
  const R = mul(k0), k = R[1] & 1n ? N - k0 : k0, e = mod(big(await tagged("BIP0340/challenge", b32(R[0]), b32(Q[0]), msg)), N);
  return hex(b32(R[0])) + hex(b32(mod(k + e * d, N)));
}

export class Relays {
  #secret = mod(big(rnd(32)), N); #who = hex(b32(mul(this.#secret)[0])); #socks = new Map(); #topics = []; #recent = []; #seen = new Set(); #shut = false; #beat; #take;
  /** take(宛先, 中身) が、届くたびに呼ばれる。 */
  constructor(urls, take) {
    this.#take = take;
    for (const u of urls) this.#open(u, 1000);
    // 眠っていたPCなどで、切れたことに気づけない線を見つける
    this.#beat = setInterval(() => { for (const s of this.#socks.values()) if (s.w.readyState === 1) Date.now() - s.heard > 110000 ? s.w.close() : this.#sub(s.w); }, 50000);
  }
  get up() { return [...this.#socks.values()].filter(s => s.w.readyState === 1).length; }
  listen(topics) { this.#topics = topics; for (const s of this.#socks.values()) if (s.w.readyState === 1) this.#sub(s.w); }
  #sub(w) { w.send(JSON.stringify(this.#topics.length ? ["REQ", "wb", { kinds: [KIND], "#x": this.#topics }] : ["CLOSE", "wb"])); }
  #open(url, wait) {
    if (this.#shut) return;
    const w = new WebSocket(url), s = { w, heard: Date.now() };
    this.#socks.set(url, s);
    w.onopen = () => { wait = 1000; s.heard = Date.now(); this.#sub(w); for (const [t, e] of this.#recent) if (Date.now() - t < 12000) w.send(e); };
    w.onmessage = m => {
      s.heard = Date.now();
      let d; try { d = JSON.parse(m.data); } catch { return; }
      const e = d?.[0] === "EVENT" && d[2], topic = Array.isArray(e?.tags) && e.tags.find(t => t?.[0] === "x")?.[1];
      if (!topic || typeof e.content !== "string" || this.#shut || this.#seen.has(e.id) || !this.#topics.includes(topic)) return;
      if (this.#seen.size > 2000) this.#seen.clear();
      this.#seen.add(e.id); this.#take(topic, e.content);
    };
    w.onclose = () => { if (!this.#shut) setTimeout(() => this.#open(url, Math.min(wait * 2, 60000)), wait * (.7 + Math.random() * .6)); };
  }
  async publish(topic, content) {
    const e = { pubkey: this.#who, created_at: Math.floor(Date.now() / 1000), kind: KIND, tags: [["x", topic]], content };
    const id = await sha(utf(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])));
    const text = JSON.stringify(["EVENT", { ...e, id: hex(id), sig: await sign(id, this.#secret) }]);
    if (this.#shut) return;
    this.#recent = [...this.#recent.filter(([t]) => Date.now() - t < 12000), [Date.now(), text]];
    for (const s of this.#socks.values()) if (s.w.readyState === 1) s.w.send(text);
  }
  close() { this.#shut = true; clearInterval(this.#beat); for (const s of this.#socks.values()) s.w.close(); }
}
