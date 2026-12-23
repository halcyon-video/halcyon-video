// The Remote Play viewer page, run whole against a fake store server: what it
// does when the network under a running stream changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };

const element = () => Object.assign(new EventTarget(), {
  style: {}, classList: { add() {}, toggle() {}, contains: () => false }, querySelectorAll: () => [],
  getBoundingClientRect: () => ({}), textContent: '',
});
class Peer {
  static all: Peer[] = [];
  static refuseOffers = false;
  connectionState = 'new';
  iceConnectionState = 'new';
  onconnectionstatechange: (() => void) | null = null;
  constructor() { Peer.all.push(this); }
  async setRemoteDescription() { if (Peer.refuseOffers) throw new Error('bad offer'); }
  async createAnswer() { return { sdp: 'answer' }; }
  async setLocalDescription() {}
  async addIceCandidate() {}
  close() { this.connectionState = 'closed'; }
  become(state: string) { this.connectionState = state; this.onconnectionstatechange?.(); }
}

const sent: string[] = [];
let deliver: ((msgs: unknown[]) => void) | null = null; // the hanging long-poll
const fakes: Record<string, unknown> = {
  window: Object.assign(new EventTarget(), {
    setTimeout: (...a: any[]) => (setTimeout as any)(...a), matchMedia: () => ({ matches: false }),
  }),
  document: Object.assign(new EventTarget(), { getElementById: element, body: element() }),
  location: { search: '', href: '' },
  sessionStorage: { getItem: () => null, setItem() {} },
  Audio: class { async play() {} },
  RTCPeerConnection: Peer,
  requestAnimationFrame: () => 0,
  fetch: async (url: string, init: any = {}) => {
    if (url.startsWith('/__remote/status')) return Response.json({ hostOnline: true });
    if (url.startsWith('/__remote/send')) { sent.push(JSON.parse(init.body).type); return Response.json({}); }
    return new Promise((resolve, reject) => {
      deliver = (msgs) => resolve(Response.json({ msgs }));
      init.signal?.addEventListener('abort', () => reject(init.signal.reason));
    });
  },
};

test('a stream whose network went away is asked for again at once', async (t) => {
  for (const [k, value] of Object.entries(fakes)) Object.defineProperty(globalThis, k, { configurable: true, writable: true, value });
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const hellos = () => sent.filter((m) => m === 'hello').length;
  await import('../src/remote-viewer.ts');
  await settle();
  assert.equal(hellos(), 1);

  deliver!([{ type: 'offer', payload: { sdp: 'x' } }]);
  await settle();
  Peer.all[0].become('connected');
  await settle();
  // Nothing more to say: the page now sits in a long poll the server may hold
  // for 25 seconds, and which a changed network may never answer at all.
  Peer.all[0].become('disconnected');
  await settle();
  t.mock.timers.tick(1500);
  await settle();
  assert.equal(hellos(), 2, 'the viewer does not sit out the poll in front of a frozen picture');

  // An offer the browser rejects must not end the page's loop either.
  Peer.refuseOffers = true;
  deliver!([{ type: 'offer', payload: { sdp: 'x' } }]);
  await settle();
  t.mock.timers.tick(1500);
  await settle();
  assert.equal(hellos(), 3);
});
