// Corner minimap: top-down floor that turns with you, red arrow in the middle (you), crew dots,
// items once someone has seen them. Rooms nobody has walked through yet stay dim.
import { MAP, T, W, H, solid, FURNITURE, CIRCLE, LOOKS } from './layout.js';

const K = 7; // pixels per meter
const FLOOR = { L: '#6a4848', B: '#665070', K: '#9a9a8c', A: '#a0a49a', G: '#6c6c66', H: '#6a5038', S: '#5e4632', D: '#6a5038' };
export const CREW_COLORS = ['#d06030', '#3080c0', '#40a050', '#b040b0', '#c0b030', '#30b0b0'];

function speckle(g, x, y, w, h, n) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(0,0,0,${0.08 + Math.random() * 0.15})`;
    g.fillRect(x + Math.random() * w, y + Math.random() * h, 2, 2);
  }
}

export function createMinimap(canvas) {
  const g = canvas.getContext('2d');
  const base = document.createElement('canvas');
  base.width = W * T * K; base.height = H * T * K;
  const b = base.getContext('2d');
  const px = T * K;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = MAP[r][c];
    if (solid(ch)) continue; // walls stay black, like the reference
    b.fillStyle = FLOOR[ch] || '#5a4a3a';
    b.fillRect(c * px, r * px, px + 0.5, px + 0.5);
    speckle(b, c * px, r * px, px, px, 10);
  }
  b.fillStyle = 'rgba(20,14,10,.75)';
  for (const [x, z, w, d] of FURNITURE) b.fillRect((x - w / 2) * K, (z - d / 2) * K, w * K, d * K);
  b.strokeStyle = '#a01818'; b.lineWidth = 2;
  b.beginPath(); b.arc(CIRCLE.x * K, CIRCLE.z * K, CIRCLE.r * K, 0, 7); b.stroke();

  // Dim overlay with holes cut where the crew has been.
  const fog = document.createElement('canvas');
  fog.width = base.width; fog.height = base.height;
  const f = fog.getContext('2d');
  const visited = new Set();
  const resetFog = () => { visited.clear(); f.globalCompositeOperation = 'source-over'; f.fillStyle = 'rgba(0,0,0,.72)'; f.clearRect(0, 0, fog.width, fog.height); f.fillRect(0, 0, fog.width, fog.height); };
  resetFog();
  function reveal(x, z) {
    const c0 = Math.floor(x / T), r0 = Math.floor(z / T);
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const c = c0 + dc, r = r0 + dr, key = c + ',' + r;
      if (visited.has(key) || r < 0 || c < 0 || r >= H || c >= W) continue;
      visited.add(key);
      f.clearRect(c * px, r * px, px, px);
    }
  }

  function draw(me, snap, cfg, myId) {
    const S = canvas.width;
    for (const p of snap.players) if (!p.down) reveal(p.x, p.z);
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    g.save();
    g.translate(S / 2, S / 2);
    g.rotate(me.yaw); // your facing direction is always up
    g.translate(-me.x * K, -me.z * K);
    g.drawImage(base, 0, 0);
    g.drawImage(fog, 0, 0);
    // Items someone has seen (not ones already in the book).
    const seen = new Set(snap.seen || []);
    for (const it of snap.items) {
      if (!seen.has(it.id) || it.inBook || it.holder) continue;
      const deed = cfg.items[it.id].kind === 'deed';
      g.fillStyle = deed ? '#f4ecd0' : '#f0c030';
      g.fillRect(it.x * K - 3, it.z * K - 3, 6, 6);
    }
    snap.players.forEach((p, i) => {
      if (p.id === myId) return;
      g.fillStyle = p.down ? '#555' : p.look ? '#' + LOOKS.colors[p.look.c].toString(16).padStart(6, '0') : CREW_COLORS[i % CREW_COLORS.length];
      g.beginPath(); g.arc(p.x * K, p.z * K, 4, 0, 7); g.fill();
    });
    g.restore();
    // You: red arrow, always in the middle pointing up.
    g.fillStyle = '#e01010';
    g.beginPath(); g.moveTo(S / 2, S / 2 - 8); g.lineTo(S / 2 + 6, S / 2 + 5); g.lineTo(S / 2 - 6, S / 2 + 5); g.closePath(); g.fill();
  }
  return { draw, resetFog };
}
