// Builds the house, props, items, ghost and player models with a PS1 look.
import * as THREE from 'three';
import { MAP, T, WALL_H, W, H, solid, center, CIRCLE, BOOK, SPOTS, FURNITURE, LOOKS, cleanLook } from './layout.js';

// PS1 wobble: snap vertices to a coarse screen grid.
export function ps1(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\nvec4 sp = gl_Position; sp.xyz /= sp.w; sp.xy = floor(sp.xy * vec2(160.0, 120.0)) / vec2(160.0, 120.0); sp.xyz *= sp.w; gl_Position = sp;');
  };
  return mat;
}
const lam = (o) => ps1(new THREE.MeshLambertMaterial(o));

function canvasTex(w, h, draw, repeat = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const speckle = (g, w, h, n, col) => { g.fillStyle = col; for (let i = 0; i < n; i++) g.fillRect(Math.random() * w | 0, Math.random() * h | 0, 1, 1); };

const TEX = {
  wallpaper: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#8a7f62'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7a6f52'; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 3, h);
    speckle(g, w, h, 60, '#5d5440');
    g.fillStyle = 'rgba(60,40,20,.35)'; g.fillRect(18, 20, 9, 12); // water stain
  }),
  wood: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#5a3d26'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4a311e'; for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 1);
    speckle(g, w, h, 80, '#6b4a30');
  }),
  tile: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#b8b8a8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8f8f80'; for (let i = 0; i < w; i += 8) { g.fillRect(i, 0, 1, h); g.fillRect(0, i, w, 1); }
    speckle(g, w, h, 40, '#7a7a6a');
  }),
  carpet: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#5c3b3b'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 300, '#4a2e2e'); speckle(g, w, h, 150, '#6d4848');
  }),
  concrete: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#6a6a66'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 300, '#5a5a56'); g.fillStyle = '#4d4d49'; g.fillRect(4, 10, 14, 1); g.fillRect(17, 11, 8, 1);
  }),
  ceiling: () => canvasTex(32, 32, (g, w, h) => { g.fillStyle = '#6e6a60'; g.fillRect(0, 0, w, h); speckle(g, w, h, 200, '#5e5a52'); }),
};
const FLOOR = { L: 'carpet', B: 'carpet', K: 'tile', A: 'tile', G: 'concrete', H: 'wood', S: 'wood', D: 'wood' };

export function labelTex(lines, { w = 128, h = 64, bg = '#e8e0c8', fg = '#222', font = 12 } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = `bold ${font}px monospace`; g.textAlign = 'center';
    lines.forEach((l, i) => g.fillText(l, w / 2, (h / (lines.length + 1)) * (i + 1) + font / 3));
  });
}

export function buildHouse(scene) {
  const mats = {};
  const mat = (k) => (mats[k] ??= lam({ map: TEX[k]() }));
  const wallGeo = new THREE.BoxGeometry(T, WALL_H, T);
  const floorGeo = new THREE.PlaneGeometry(T, T).rotateX(-Math.PI / 2);
  const ceilGeo = new THREE.PlaneGeometry(T, T).rotateX(Math.PI / 2);
  // Instanced walls/floors keep it to a handful of draw calls.
  const walls = [], floors = {}, ceil = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = MAP[r][c], p = center(c, r);
    if (solid(ch)) { walls.push(p); continue; }
    const k = FLOOR[ch] || 'wood';
    (floors[k] ??= []).push(p); ceil.push(p);
  }
  const inst = (geo, m, pts, y) => {
    const im = new THREE.InstancedMesh(geo, m, pts.length), o = new THREE.Object3D();
    pts.forEach((p, i) => { o.position.set(p.x, y, p.z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    scene.add(im); return im;
  };
  inst(wallGeo, mat('wallpaper'), walls, WALL_H / 2);
  for (const [k, pts] of Object.entries(floors)) inst(floorGeo, mat(k), pts, 0);
  inst(ceilGeo, mat('ceiling'), ceil, WALL_H);

  // Front door, on the inside face of the 'F' tile.
  const fr = MAP.findIndex((row) => row.includes('F')), fc = MAP[fr].indexOf('F'), fp = center(fc, fr);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.08), lam({ map: labelTex(['', 'FRONT', 'DOOR', '', '(locked)'], { bg: '#4a2e1c', fg: '#c9a46a', h: 128 }) }));
  door.position.set(fp.x, 1.05, fp.z - T / 2 - 0.04); scene.add(door);

  for (const [x, z, w, d, h, color, label] of FURNITURE) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam({ color }));
    m.position.set(x, h / 2, z); m.name = label; scene.add(m);
  }

  // "Open House" sign by the door, and a sad fruit bowl.
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), lam({ map: labelTex(['OPEN HOUSE', 'Dream Key Realty', '"No ghosts!"'], { bg: '#d8c048', fg: '#3a2a00' }), side: THREE.DoubleSide }));
  sign.position.set(fp.x + 2, 1.6, fp.z - T / 2 - 0.02); sign.rotation.y = Math.PI; scene.add(sign);

  // Ritual circle, symbols, book.
  const ring = new THREE.Mesh(new THREE.RingGeometry(CIRCLE.r - 0.12, CIRCLE.r, 40).rotateX(-Math.PI / 2), lam({ color: 0x7a1010, emissive: 0x300000 }));
  ring.position.set(CIRCLE.x, 0.02, CIRCLE.z); scene.add(ring);
  const symbols = SPOTS.map((s) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2),
      lam({ map: symbolTex(s.name), transparent: true, emissive: 0x200000 }));
    m.position.set(s.x, 0.03, s.z); scene.add(m); return m;
  });
  const book = new THREE.Group();
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.5), lam({ color: 0x3a2618 }));
  stand.position.y = 0.45;
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.5), lam({ color: 0xd8ccaa, emissive: 0x2a2010 }));
  pages.position.y = 0.95; pages.rotation.x = -0.25;
  book.add(stand, pages); book.position.set(BOOK.x, 0, BOOK.z); scene.add(book);

  // The last crew left one shoe. Nobody asks about the shoe.
  const shoe = new THREE.Group();
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.12), lam({ color: 0xeeeeee }));
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.11), lam({ color: 0x3050a0 }));
  sole.position.y = 0.025; top.position.set(-0.04, 0.1, 0);
  shoe.add(sole, top); shoe.position.set(BOOK.x + 0.7, 0, BOOK.z + 0.5); shoe.rotation.y = 0.7; scene.add(shoe);
  return { symbols, book, door };
}

function symbolTex(name) {
  return canvasTex(64, 64, (g, w) => {
    g.clearRect(0, 0, w, w); g.strokeStyle = '#a01818'; g.fillStyle = '#a01818'; g.lineWidth = 4;
    g.beginPath(); g.arc(32, 32, 28, 0, 7); g.stroke();
    g.beginPath();
    if (name === 'EYE') { g.ellipse(32, 32, 18, 9, 0, 0, 7); g.stroke(); g.beginPath(); g.arc(32, 32, 5, 0, 7); g.fill(); }
    if (name === 'HAND') { g.fillRect(22, 30, 20, 16); for (let i = 0; i < 4; i++) g.fillRect(22 + i * 5, 16, 3, 15); g.fillRect(40, 28, 8, 3); }
    if (name === 'MOON') { g.arc(32, 32, 16, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(40, 27, 14, 0, 7); g.fill(); }
  });
}

// --- items ---
export function itemMesh(it) {
  const g = new THREE.Group();
  const add = (geo, color, y = 0, extra = {}) => { const m = new THREE.Mesh(geo, lam({ color, ...extra })); m.position.y = y; g.add(m); return m; };
  switch (it.label) {
    case 'Rubber Duck': add(new THREE.BoxGeometry(0.3, 0.2, 0.22), 0xf0d020, 0.1); add(new THREE.SphereGeometry(0.1, 6, 5), 0xf0d020, 0.27).position.x = 0.08; add(new THREE.BoxGeometry(0.08, 0.04, 0.08), 0xe07010, 0.26).position.x = 0.2; break;
    case 'Casserole': add(new THREE.CylinderGeometry(0.25, 0.22, 0.14, 8), 0xd0d0d0, 0.07); add(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 8), 0xb06a30, 0.15); break;
    case 'Live Laugh Love Sign': add(new THREE.BoxGeometry(0.6, 0.25, 0.03), 0xffffff, 0.15, { map: labelTex(['Live Laugh', 'Love'], { bg: '#f4eadb', fg: '#6a4a8a', w: 64, h: 32, font: 9 }) }); break;
    case 'Garden Gnome': add(new THREE.CylinderGeometry(0.1, 0.13, 0.22, 6), 0x2050a0, 0.11); add(new THREE.SphereGeometry(0.08, 6, 5), 0xf0c8a0, 0.28); add(new THREE.ConeGeometry(0.09, 0.2, 6), 0xc02020, 0.42); break;
    case 'Scented Candle': add(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 8), 0xe8e0f0, 0.1); add(new THREE.SphereGeometry(0.03, 4, 3), 0xffcc55, 0.25, { emissive: 0xffaa00 }); break;
    case "Realtor's Headshot": add(new THREE.BoxGeometry(0.3, 0.38, 0.03), 0xffffff, 0.2, { map: labelTex(['DALE', ':)', 'SOLD!'], { bg: '#c8b070', fg: '#302010', w: 32, h: 48, font: 8 }) }); break;
    default: { // deed half
      const m = add(new THREE.PlaneGeometry(0.4, 0.5).rotateX(-Math.PI / 2), 0xffffff, 0.02,
        { map: labelTex(['DEED', it.half ? '...rest' : 'part 1...', '~~~~'], { bg: '#e8dcb0', w: 32, h: 40, font: 7 }), emissive: 0x302810, side: THREE.DoubleSide });
      m.rotation.z = it.half ? 0.3 : -0.3;
    }
  }
  return g;
}

// --- ghost: a classic bedsheet, a little too tall, with a scratched-out name sticker ---
export function ghostMesh() {
  const g = new THREE.Group();
  // Round dome head (a pointed hood reads as the wrong costume), then a skirt that flares out.
  const HR = 0.42, HY = 2.08, pts = [];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.01, Math.sin(a) * HR), HY + Math.cos(a) * HR)); }
  for (let i = 1; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(HR + t * t * 0.38, HY - t * (HY - 0.15))); }
  const geo = new THREE.LatheGeometry(pts, 12);
  const pos = geo.attributes.position; // ragged hem
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < 0.3) pos.setY(i, pos.getY(i) + Math.sin(Math.atan2(pos.getZ(i), pos.getX(i)) * 5) * 0.12);
  geo.computeVertexNormals();
  const sheet = new THREE.Mesh(geo, lam({ color: 0xe8e8e0, emissive: 0x202024, transparent: true, opacity: 0.92, side: THREE.DoubleSide }));
  g.add(sheet);
  for (const x of [-0.14, 0.14]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    eye.scale.set(1, 1.5, 0.5); eye.position.set(x, 2.14, 0.4); g.add(eye);
  }
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), lam({
    map: canvasTex(64, 40, (c) => {
      c.fillStyle = '#c82020'; c.fillRect(0, 0, 64, 40); c.fillStyle = '#fff'; c.fillRect(2, 15, 60, 23);
      c.font = 'bold 8px monospace'; c.fillText('HELLO', 18, 9); c.fillStyle = '#000'; c.font = '6px monospace'; c.fillText('my name is', 14, 14);
      c.strokeStyle = '#111'; c.lineWidth = 3; c.beginPath(); for (let x = 6; x < 58; x += 4) c.lineTo(x, 22 + (x % 8 ? 10 : 0)); c.stroke();
    }), transparent: true }));
  tag.position.set(0.12, 1.75, 0.53); tag.rotation.x = -0.15; g.add(tag);
  g.userData.sheet = sheet;
  return g;
}

// --- other players ---
export function playerMesh(i, name, look) {
  const L = cleanLook(look, i);
  const g = new THREE.Group(), color = LOOKS.colors[L.c];
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 1.1, 7), lam({ color }));
  body.position.y = 0.85;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 6), lam({ color: 0xe0c0a0 }));
  head.position.y = 1.6;
  const torch = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.25, 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffcc }));
  torch.position.set(0.25, 1.2, -0.3);
  g.add(body, head, torch);
  const box = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lam({ color: c })); m.position.set(x, y, z); g.add(m); return m; };
  const cyl = (rt, rb, h, c, y, seg = 8) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), lam({ color: c })); m.position.y = y; g.add(m); return m; };
  // Hats. -z is the front of the model.
  if (L.h === 1) { cyl(0.2, 0.21, 0.1, color, 1.76); box(0.2, 0.03, 0.16, color, 0, 1.73, -0.22); }
  if (L.h === 2) { cyl(0, 0.13, 0.32, 0xff40a0, 1.92, 6); }
  if (L.h === 3) { cyl(0.19, 0.21, 0.16, 0x803030, 1.74); cyl(0.05, 0.05, 0.06, 0xeeeeee, 1.85); }
  if (L.h === 4) { cyl(0.03, 0.17, 0.42, 0xff6010, 1.95, 8); box(0.38, 0.04, 0.38, 0xff6010, 0, 1.75, 0); cyl(0.11, 0.13, 0.06, 0xffffff, 1.92); }
  if (L.h === 5) { cyl(0.23, 0.2, 0.16, 0x888888, 1.78); box(0.3, 0.03, 0.04, 0x333333, 0.3, 1.8, 0); }
  if (L.h === 6) { const c = cyl(0.21, 0.21, 0.12, 0xf0c020, 1.78, 6); c.material.side = THREE.DoubleSide; }
  // Faces.
  if (L.f === 1) { box(0.3, 0.06, 0.04, 0x111111, 0, 1.63, -0.18); }
  if (L.f === 2) { box(0.18, 0.04, 0.04, 0x3a2410, 0, 1.53, -0.19); }
  if (L.f === 3) { const n = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), lam({ color: 0xff2020 })); n.position.set(0, 1.58, -0.2); g.add(n); }
  if (name) {
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex([name], { bg: '#000', fg: '#ddd', w: 96, h: 20, font: 11 }), transparent: true, opacity: 0.8 }));
    tag.scale.set(0.9, 0.19, 1); tag.position.y = 2.25;
    g.add(tag);
  }
  return g;
}
