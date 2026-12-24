// Race together: one small room per link, for up to four players. The room only passes messages on and keeps the order of the
// finish; every player's own browser runs their race. Sleeping rooms cost nothing (WebSocket hibernation). The rest of the site
// is plain files, which Cloudflare serves without starting this script (see wrangler.jsonc).
import { DurableObject } from 'cloudflare:workers';

const SEATS = 4, ROOM = /^\/room\/([BCDFGHJKLMNPQRSTVWXZ2-9]{6})$/, HOME = /^https:\/\/double-double\.shrujalbhandari\.in$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const LEAD = 4200, IDLE = 30 * 60e3, FAST = 24; // countdown and a little to spare; empty talk closes a room after half an hour; messages a second

export default {
  async fetch(req, env) {
    const m = ROOM.exec(new URL(req.url).pathname); if (!m) return new Response('Not found', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('This address is for the game itself.', { status: 426 });
    if (!HOME.test(req.headers.get('Origin') || '')) return new Response('Forbidden', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  },
};

const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, n);

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.rate = new Map();
    // seats: { id, key, name, school, color, on, ready, race, done }; race: number of the race that is on or was the last one
    ctx.blockConcurrencyWhile(async () => { this.r = (await ctx.storage.get('room')) || { seats: [], host: -1, race: 0, at: 0 }; });
  }
  keep() { return this.ctx.storage.put('room', this.r); }
  fetch() {
    const [mine, theirs] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(theirs); theirs.serializeAttachment({ id: -1 }); return new Response(null, { status: 101, webSocket: mine });
  }
  id(ws) { return ws.deserializeAttachment()?.id ?? -1; }
  tell(msg, but) { for (const ws of this.ctx.getWebSockets()) if (ws !== but && this.id(ws) >= 0) try { ws.send(msg); } catch { /* it is closing */ } }
  seat(id) { return this.r.seats.find((s) => s.id === id); }
  // still on the road in the race that is on
  get racing() { return this.r.seats.some((s) => s.on && s.race === this.r.race && !s.done && !s.out) && this.r.race > 0; }
  news() {
    const { seats, host, race, at } = this.r;
    this.tell(JSON.stringify({ t: 'room', host, race, at, racing: this.racing, seats: seats.map(({ key, ...s }) => s) }));
  }
  async save() {
    const r = this.r; if (!this.seat(r.host)?.on) r.host = r.seats.find((s) => s.on)?.id ?? -1; // the next one takes over when the host leaves
    await this.keep(); this.news();
  }

  async webSocketMessage(ws, m) {
    if (ws.readyState !== 1) return; // it has just been closed here
    const now = Date.now(), id = this.id(ws), q = this.rate.get(ws) || { t: now, n: 0 }; if (now - q.t > 1000) { q.t = now; q.n = 0; } this.rate.set(ws, q);
    if (++q.n > FAST * 2) { ws.close(1008, 'too many messages'); return; }
    if (typeof m !== 'string') { // where a truck is: passed on as it is, with the seat number in front
      if (id < 0 || m.byteLength !== 11) return; const b = new Uint8Array(12); b[0] = id; b.set(new Uint8Array(m), 1); this.tell(b, ws); return;
    }
    if (m === 't') { ws.send(`t${now}`); return; } // what time is it here?
    if (m.length > 400) return; let o; try { o = JSON.parse(m); } catch { return; } if (!o || typeof o !== 'object') return;
    const r = this.r;
    if (o.t === 'hi' && id < 0) {
      const key = text(o.key, 40); if (key.length < 16) return;
      let s = r.seats.find((x) => x.key === key); // back after the connection was lost
      if (!s) {
        if (!this.racing) r.seats = r.seats.filter((x) => x.on); // the seats of those who left can be taken again
        const free = [0, 1, 2, 3].find((i) => !r.seats.some((x) => x.id === i));
        if (free === undefined || r.seats.length >= SEATS) { ws.send('{"t":"full"}'); ws.close(4001, 'full'); return; }
        s = { id: free, key, race: 0, done: 0 }; r.seats.push(s);
      } else for (const old of this.ctx.getWebSockets()) if (old !== ws && this.id(old) === s.id) { old.serializeAttachment({ id: -1 }); old.close(4002, 'opened again'); }
      Object.assign(s, { name: text(o.name, 40), school: text(o.school, 60), color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : '', on: true, ready: !!o.ready, out: false });
      ws.serializeAttachment({ id: s.id }); ws.send(JSON.stringify({ t: 'you', id: s.id })); await this.ctx.storage.setAlarm(now + IDLE); await this.save(); return;
    }
    const s = this.seat(id); if (!s) return;
    if (o.t === 'ready') { s.ready = true; await this.save(); }
    else if (o.t === 'go' && id === r.host && !this.racing) {
      const on = r.seats.filter((x) => x.on); if (on.some((x) => !x.ready)) return;
      r.seats = on; r.race++; r.at = now + LEAD; for (const x of on) { x.race = r.race; x.done = 0; x.out = false; } await this.ctx.storage.setAlarm(now + IDLE); await this.save();
    } else if (o.t === 'done' && s.race === r.race && !s.done && now > r.at + 60e3) { s.done = now - r.at; await this.save(); } // the order of the finish is the order in which it is heard here
    else if (o.t === 'out' && !s.done) { s.out = true; await this.save(); } // gave up, but still in the room
  }
  async gone(ws) {
    const id = this.id(ws); this.rate.delete(ws); if (id < 0) return; ws.serializeAttachment({ id: -1 });
    const s = this.seat(id); if (!s || this.ctx.getWebSockets().some((x) => x !== ws && x.readyState === 1 && this.id(x) === id)) return; // already back on a new line
    s.on = false;
    if (s.race !== this.r.race || !this.r.race) this.r.seats = this.r.seats.filter((x) => x !== s);
    if (!this.r.seats.some((x) => x.on) && !this.racing) await this.ctx.storage.setAlarm(Date.now() + 2 * 60e3); // time to come back
    await this.save();
  }
  webSocketClose(ws) { try { ws.close(); } catch { /* it is closed already */ } return this.gone(ws); }
  webSocketError(ws) { return this.gone(ws); }
  async alarm() {
    for (const ws of this.ctx.getWebSockets()) { ws.serializeAttachment({ id: -1 }); ws.close(4003, 'idle'); }
    this.r = { seats: [], host: -1, race: 0, at: 0 }; await this.ctx.storage.deleteAll();
  }
}
