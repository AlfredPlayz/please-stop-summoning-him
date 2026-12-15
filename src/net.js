// PeerJS rooms. The host's browser runs the game; clients send input and get snapshots.
// Voice is a full mesh of WebRTC calls, so everyone hears everyone (positioned by main.js).
const Peer = window.Peer;
const PREFIX = 'psh-room-';

function open(id) {
  return new Promise((res, rej) => {
    const p = id ? new Peer(id) : new Peer();
    p.on('open', () => res(p));
    p.on('error', rej);
  });
}

function voiceMesh(peer, mic, h) {
  const calls = new Map();
  const take = (call) => {
    calls.set(call.peer, call);
    call.on('stream', (s) => h.onStream(call.peer, s));
    call.on('close', () => calls.delete(call.peer));
  };
  peer.on('call', (call) => { call.answer(mic); take(call); });
  // Lower id calls higher id, so each pair makes exactly one call.
  return (ids) => {
    if (!mic) return;
    for (const id of ids) if (id !== peer.id && id > peer.id && !calls.has(id)) take(peer.call(id, mic));
  };
}

export async function host(code, mic, h) {
  const peer = await open(PREFIX + code);
  const conns = new Map();
  const mesh = voiceMesh(peer, mic, h);
  peer.on('connection', (c) => {
    c.on('open', () => conns.set(c.peer, c));
    c.on('data', (m) => h.onMessage(c.peer, m));
    c.on('close', () => { conns.delete(c.peer); h.onLeave(c.peer); });
  });
  return {
    id: peer.id,
    send(to, m) { conns.get(to)?.open && conns.get(to).send(m); },
    broadcast(m) { for (const c of conns.values()) if (c.open) c.send(m); },
    roster(ids) { mesh(ids); },
  };
}

export async function join(code, mic, h) {
  const peer = await open();
  const mesh = voiceMesh(peer, mic, h);
  const c = peer.connect(PREFIX + code, { reliable: true });
  await new Promise((res, rej) => {
    c.on('open', res);
    peer.on('error', rej);
    setTimeout(() => rej(new Error('No room with that code.')), 8000);
  });
  c.on('data', (m) => h.onMessage('host', m));
  c.on('close', () => h.onLeave('host'));
  return { id: peer.id, send(m) { c.open && c.send(m); }, roster(ids) { mesh(ids); } };
}
