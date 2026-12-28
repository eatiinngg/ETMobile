// 連線層。所有手機都主動連到公開 MQTT 中繼站，所以行動網路和 Wi-Fi 混用也能通。
// 同時連兩個中繼站、訊息各送一份，其中一個掛掉仍可繼續；重複的由序號濾掉。
// 每位玩家和房主之間用 ECDH 換出的金鑰加密，中繼站和其他玩家都看不到你的手牌。
(function (root) {
  const BROKERS = root.BIGTWO_BROKERS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = u8 => { let s = ''; for (const x of u8) s += String.fromCharCode(x); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const randomId = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');

  // 最小的 MQTT 3.1.1 客戶端：只用 QoS 0 的訂閱與發布。
  class Mqtt {
    constructor(url, topic, onMessage, onStatus) {
      Object.assign(this, { url, topic, onMessage, onStatus, up: false, closed: false, wait: 1000 });
      this.open();
      this.timer = setInterval(() => this.check(), 5000);
    }
    open() {
      if (this.closed) return;
      this.buf = new Uint8Array(0);
      this.heard = Date.now(); this.pinged = 0;
      let ws;
      try { ws = new WebSocket(this.url, 'mqtt'); } catch { return this.retry(); }
      this.ws = ws; ws.binaryType = 'arraybuffer';
      ws.onopen = () => this.send(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('bt' + randomId(9))]);
      ws.onmessage = e => { if (ws === this.ws) this.receive(new Uint8Array(e.data)); };
      ws.onclose = () => { if (ws === this.ws) this.drop(); };
    }
    drop() {
      const ws = this.ws; this.ws = null;
      if (ws) { try { ws.close(); } catch {} }
      if (this.up) { this.up = false; this.onStatus(); }
      this.retry();
    }
    retry() {
      if (this.closed) return;
      clearTimeout(this.again);
      this.again = setTimeout(() => this.open(), this.wait);
      this.wait = Math.min(this.wait * 2, 15000);
    }
    // 手機從背景回來時連線常常已經死了但沒有通知，所以用 ping 主動確認。
    check(urgent) {
      if (!this.ws) { if (urgent) { this.wait = 1000; clearTimeout(this.again); this.open(); } return; }
      const now = Date.now();
      if (this.pinged && this.heard < this.pinged && now - this.pinged > 4500) return this.drop();
      if (!this.up && now - this.heard > 12000) return this.drop();
      if (this.up && (urgent || now - this.heard > 15000) && !(this.pinged > this.heard)) { this.pinged = now; this.send(0xc0, []); }
      if (urgent) setTimeout(() => this.check(), 5000);
    }
    send(head, body) {
      if (!this.ws || this.ws.readyState !== 1) return;
      const len = []; let n = body.length;
      do { let d = n % 128; n = n >> 7; if (n) d |= 128; len.push(d); } while (n);
      const out = new Uint8Array(1 + len.length + body.length);
      out[0] = head; out.set(len, 1); out.set(body, 1 + len.length);
      this.ws.send(out);
    }
    receive(chunk) {
      this.heard = Date.now();
      const all = new Uint8Array(this.buf.length + chunk.length);
      all.set(this.buf); all.set(chunk, this.buf.length);
      let at = 0;
      for (;;) {
        let len = 0, shift = 0, i = at + 1, more = true;
        while (more && i < all.length) { len |= (all[i] & 127) << shift; shift += 7; more = all[i++] > 127; }
        if (more || i + len > all.length) break;
        this.packet(all[at] >> 4, all.subarray(i, i + len));
        at = i + len;
      }
      this.buf = all.slice(at);
    }
    packet(type, body) {
      if (type === 2) {
        if (body[1] !== 0) return this.drop();
        this.send(0x82, [0, 1, ...str(this.topic), 0]);
      } else if (type === 9) {
        if (body[2] === 128) return this.drop();
        this.up = true; this.wait = 1000; this.onStatus();
      } else if (type === 3) {
        const n = body[0] * 256 + body[1];
        this.onMessage(dec.decode(body.subarray(2 + n)));
      }
    }
    publish(topic, text) { if (this.up) this.send(0x30, Uint8Array.from([...str(topic), ...enc.encode(text)])); }
    close() { this.closed = true; clearInterval(this.timer); clearTimeout(this.again); const ws = this.ws; this.ws = null; if (ws) setTimeout(() => ws.close(), 300); }
  }
  const str = s => { const u = enc.encode(s); return [u.length >> 8, u.length & 255, ...u]; };

  const CURVE = { name: 'ECDH', namedCurve: 'P-256' };
  async function newIdentity() {
    const k = await crypto.subtle.generateKey(CURVE, true, ['deriveKey']);
    return { id: randomId(8), pub: b64(new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey))), key: await crypto.subtle.exportKey('jwk', k.privateKey) };
  }
  async function roomTopic(code) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('etmobile-bigtwo-1:' + code)));
    return 'etbig2/' + [...h.subarray(0, 12)].map(x => x.toString(16).padStart(2, '0')).join('');
  }

  // 一條頻道：host 收 <room>/h，玩家收 <room>/c/<id>。
  class Channel {
    constructor(me, role, onMessage, onStatus) { Object.assign(this, { me, role, onMessage, onStatus, seq: 0, last: {}, keys: {}, queue: Promise.resolve(), links: [] }); }
    async start(code) {
      this.priv = await crypto.subtle.importKey('jwk', this.me.key, CURVE, false, ['deriveKey']);
      this.base = await roomTopic(code);
      if (this.closed) return;
      const own = this.role === 'host' ? this.base + '/h' : this.base + '/c/' + this.me.id;
      // 解密是非同步的，排隊處理才能維持順序。
      this.links = BROKERS.map(u => new Mqtt(u, own, t => { this.queue = this.queue.then(() => this.receive(t)).catch(() => {}); }, () => this.onStatus(this.up)));
    }
    get up() { return this.links.some(l => l.up); }
    check() { this.links.forEach(l => l.check(true)); }
    async shared(pub) {
      return this.keys[pub] ||= crypto.subtle.deriveKey(
        { name: 'ECDH', public: await crypto.subtle.importKey('raw', unb64(pub), CURVE, false, []) }, this.priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }
    // pub 是對方的公鑰；玩家第一次還不知道房主公鑰時傳 null，只送出自己的公鑰。
    async send(to, pub, data) {
      const msg = { id: this.me.id, pub: this.me.pub };
      if (pub) {
        this.seq = Math.max(this.seq + 1, Date.now());
        const iv = crypto.getRandomValues(new Uint8Array(12)), key = await this.shared(pub);
        msg.iv = b64(iv);
        msg.box = b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify({ ...data, seq: this.seq })))));
      }
      const topic = this.role === 'host' ? this.base + '/c/' + to : this.base + '/h', text = JSON.stringify(msg);
      this.links.forEach(l => l.publish(topic, text));
    }
    async receive(text) {
      if (text.length > 20000) return;
      const m = JSON.parse(text);
      if (typeof m.id !== 'string' || !/^[0-9a-f]{16}$/.test(m.id) || typeof m.pub !== 'string' || m.pub.length > 100) return;
      let data = null;
      if (m.box) {
        data = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(m.iv) }, await this.shared(m.pub), unb64(m.box))));
        if (!(data.seq > (this.last[m.pub] || 0))) return;
        this.last[m.pub] = data.seq;
      }
      this.onMessage(m.id, m.pub, data);
    }
    close() { this.closed = true; this.links.forEach(l => l.close()); }
  }

  root.Net = { Channel, newIdentity };
})(globalThis);
