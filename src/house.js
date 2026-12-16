// Builds the house, props, items, ghost and player models with a PS1 look.
import * as THREE from 'three';
import { MAP, T, WALL_H, W, H, solid, center, CIRCLE, BOOK, SPOTS, FURNITURE, LOOKS, cleanLook, ROOMS, DOORS, CLOSETS, VAN, TV, WALKIE_SPOTS, FLASH_SPOTS } from './layout.js';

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
  // Each room has its own walls so you can tell where you are ("I'm in the pink room").
  wallKitchen: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#d8c060'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c0a848'; for (let y = 0; y < h; y += 8) for (let x = (y / 8 % 2) * 8; x < w; x += 16) g.fillRect(x, y, 8, 8);
    speckle(g, w, h, 40, '#9a8a40');
  }),
  wallBedroom: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#b87a90'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#a06478'; for (let x = 0; x < w; x += 6) g.fillRect(x, 0, 2, h);
    g.fillStyle = '#e0b0c0'; for (let i = 0; i < 6; i++) g.fillRect((i * 11) % w, (i * 7) % h, 2, 2);
    speckle(g, w, h, 30, '#7a4a5a');
  }),
  wallGarage: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#7c7c78'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#5c5c58'; for (let y = 0; y < h; y += 8) { g.fillRect(0, y, w, 1); for (let x = (y / 8 % 2) * 8; x < w; x += 16) g.fillRect(x, y, 1, 8); }
    speckle(g, w, h, 80, '#666662');
  }),
  wallHall: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#6a4a2e'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#563a22'; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 1, h);
    speckle(g, w, h, 60, '#7a5a3a');
  }),
  wallStudy: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#2e4a36'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8a7a3a'; for (let y = 4; y < h; y += 16) for (let x = 4; x < w; x += 16) { g.fillRect(x, y - 2, 1, 5); g.fillRect(x - 2, y, 5, 1); }
    speckle(g, w, h, 50, '#22382a');
  }),
  wallBath: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#9ac0c8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7aa0a8'; for (let i = 0; i < w; i += 6) { g.fillRect(i, 0, 1, h); g.fillRect(0, i, w, 1); }
    speckle(g, w, h, 30, '#5a8088');
  }),
  carpetBlue: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#34406a'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 300, '#2a3458'); speckle(g, w, h, 120, '#46527a');
  }),
  checker: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#d8d4c4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2a2a2a'; for (let y = 0; y < h; y += 8) for (let x = (y / 8 % 2) * 8; x < w; x += 16) g.fillRect(x, y, 8, 8);
    speckle(g, w, h, 60, '#8a8678');
  }),
  grass: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#2e3a20'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 260, '#3a4a28'); speckle(g, w, h, 80, '#4a3a24'); // dead patches
  }),
  asphalt: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#2a2a2c'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 300, '#353537'); g.fillStyle = '#1c1c1e'; g.fillRect(3, 20, 12, 1); g.fillRect(14, 21, 6, 1);
  }),
  siding: () => canvasTex(32, 32, (g, w, h) => {
    g.fillStyle = '#8a8478'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6a655a'; for (let y = 0; y < h; y += 5) g.fillRect(0, y, w, 1);
    speckle(g, w, h, 70, '#5a554a'); g.fillStyle = 'rgba(40,50,20,.4)'; g.fillRect(0, 24, 32, 8); // moss
  }),
  slats: () => canvasTex(32, 64, (g, w, h) => {
    g.fillStyle = '#4a3426'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1a120c'; for (let y = 6; y < h - 6; y += 4) { g.fillRect(3, y, 12, 2); g.fillRect(17, y, 12, 2); }
    g.fillStyle = '#2a1c12'; g.fillRect(15, 0, 2, h); g.fillStyle = '#c0a060'; g.fillRect(13, 32, 2, 3); g.fillRect(17, 32, 2, 3);
  }),
  // The crew's van: off-white, rusty, hand-painted logo.
  van: () => canvasTex(128, 64, (g, w, h) => {
    g.fillStyle = '#cfc8b4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8a4a22'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * w | 0, h - 6 - (Math.random() * 14 | 0), 1 + (Math.random() * 3 | 0), 1 + (Math.random() * 3 | 0));
    g.fillStyle = '#b02020'; g.font = 'bold 15px Impact, sans-serif'; g.textAlign = 'center'; g.fillText('SPOOK-AWAY', w / 2, 24);
    g.fillStyle = '#333'; g.font = '9px monospace'; g.fillText('budget ghost removal', w / 2, 36); g.fillText('(est. last tuesday)', w / 2, 46);
    g.fillStyle = '#777'; g.fillRect(8, 50, 26, 6); g.fillStyle = '#222'; g.font = '5px monospace'; g.fillText("HOW'S MY DRIVING?", 21, 55);
  }),
  ceiling: () => canvasTex(32, 32, (g, w, h) => { g.fillStyle = '#6e6a60'; g.fillRect(0, 0, w, h); speckle(g, w, h, 200, '#5e5a52'); }),
};
const FLOOR = { L: 'carpet', B: 'carpetBlue', K: 'checker', A: 'tile', G: 'concrete', H: 'wood', S: 'wood', D: 'wood', F: 'wood', Y: 'grass', R: 'asphalt' };
const OUTSIDE = new Set('YR');
const WALLS = { L: 'wallpaper', K: 'wallKitchen', B: 'wallBedroom', G: 'wallGarage', H: 'wallHall', S: 'wallStudy', A: 'wallBath' };
// Dale's labels over each doorway, naming the room on the other side.
const QUIPS = { Y: 'curb appeal!', G: 'bonus room!', K: "chef's dream!", B: 'cozy!', H: 'great flow!', L: 'open concept!', S: 'home office!', A: 'as is' };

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
  const walls = [], floors = {}, ceil = [], fences = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = MAP[r][c], p = center(c, r);
    if (ch === 'X') { fences.push(p); continue; }
    if (solid(ch)) { walls.push(p); continue; }
    const k = FLOOR[ch] || 'wood';
    (floors[k] ??= []).push(p); if (!OUTSIDE.has(ch)) ceil.push(p);
  }
  const inst = (geo, m, pts, y) => {
    const im = new THREE.InstancedMesh(geo, m, pts.length), o = new THREE.Object3D();
    pts.forEach((p, i) => { o.position.set(p.x, y, p.z); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    scene.add(im); return im;
  };
  inst(wallGeo, mat('wallpaper'), walls, WALL_H / 2);
  inst(new THREE.BoxGeometry(T, 1, 0.12), mat('wood'), fences, 0.5); // saggy yard fence on the outer bounds
  // Room-colored wall faces: a plane on every wall face that borders a room tile.
  const faces = {};
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = MAP[r][c];
    if (!WALLS[ch] && !OUTSIDE.has(ch)) continue;
    const p = center(c, r);
    for (const [dc, dr, ry] of [[0, -1, 0], [0, 1, Math.PI], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]]) {
      const n = MAP[r + dr]?.[c + dc] ?? '#';
      const k = OUTSIDE.has(ch) ? (n === '#' ? 'siding' : null) : solid(n) ? WALLS[ch] : null; // outside: house siding, not fences
      if (k) (faces[k] ??= []).push({ x: p.x + dc * (T / 2 - 0.01), z: p.z + dr * (T / 2 - 0.01), ry });
    }
  }
  const faceGeo = new THREE.PlaneGeometry(T, WALL_H);
  for (const [k, list] of Object.entries(faces)) {
    const im = new THREE.InstancedMesh(faceGeo, mat(k), list.length), o = new THREE.Object3D();
    list.forEach((f, i) => { o.position.set(f.x, WALL_H / 2, f.z); o.rotation.set(0, f.ry, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    scene.add(im);
  }
  // Doorways: wall jambs either side, a header with Dale's room sign on each face.
  const DW = 1.2, DH = 2.1, side = (T - DW) / 2, roomSigns = [];
  for (const d of DOORS) {
    const g = new THREE.Group();
    for (const sx of [-1, 1]) { const j = new THREE.Mesh(new THREE.BoxGeometry(side, WALL_H, T), mat('wallHall')); j.position.set(sx * (DW / 2 + side / 2), WALL_H / 2, 0); g.add(j); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(DW, WALL_H - DH, T), mat('wallHall')); top.position.y = DH + (WALL_H - DH) / 2; g.add(top);
    d.rooms.forEach((room, i) => { // sign on the face toward room i, naming the other room
      const other = d.rooms[1 - i], dir = i === 0 ? -1 : 1;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.42), lam({ map: labelTex([ROOMS[other].toUpperCase(), `(${QUIPS[other]})`], { w: 128, h: 42, bg: '#e8d860', fg: '#3a2a00', font: 11 }) }));
      sign.position.set(0, DH + 0.3, dir * (T / 2 + 0.01)); if (dir < 0) sign.rotation.y = Math.PI; g.add(sign); roomSigns.push(sign);
    });
    g.position.set(d.x, 0, d.z); if (d.along === 'x') g.rotation.y = Math.PI / 2;
    scene.add(g);
  }
  for (const [k, pts] of Object.entries(floors)) inst(floorGeo, mat(k), pts, 0);
  inst(ceilGeo, mat('ceiling'), ceil, WALL_H);

  const fr = MAP.findIndex((row) => row.includes('F')), fc = MAP[fr].indexOf('F'), fp = center(fc, fr);

  for (const [x, z, w, d, h, color, label] of FURNITURE) {
    if (label === 'van') continue; // drawn by buildVan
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
  // Closet doors: slatted panels on the open side, so you can peek out.
  for (const c of CLOSETS) {
    const [fx, fz] = c.face, m = new THREE.Mesh(new THREE.PlaneGeometry(fx ? c.d : c.w, 2.0), mat('slats'));
    m.position.set(c.x + fx * (c.w / 2 + 0.01), 1.05, c.z + fz * (c.d / 2 + 0.01));
    m.rotation.y = Math.atan2(fx, fz); scene.add(m);
  }
  const tv = buildVan(scene, mat);
  return { symbols, book, tv, sign, roomSigns };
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
  const label = (lines, o = {}) => ({ map: labelTex(lines, { w: 48, h: 32, font: 7, ...o }) });
  switch (it.kind) { // the ghost-hunting junk
    case 'thermo': // a meat thermometer: dial and a long spike
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10).rotateX(Math.PI / 2), 0xffffff, 0.12, label(['MEAT', '°?'], { bg: '#eee', fg: '#a22' }));
      add(new THREE.CylinderGeometry(0.006, 0.003, 0.22, 4), 0xaaaaaa, -0.0);
      return g;
    case 'emf': // a TV remote with a red LED duct-taped on top
      add(new THREE.BoxGeometry(0.06, 0.025, 0.2), 0x1a1a1a, 0.02);
      for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.012, 0.01, 0.012), 0x666666, 0.035).position.set((i % 2) * 0.024 - 0.012, 0.035, (i >> 1) * 0.03 - 0.02);
      add(new THREE.BoxGeometry(0.07, 0.012, 0.04), 0x9a9a9a, 0.04).position.z = -0.075; // tape
      add(new THREE.BoxGeometry(0.02, 0.02, 0.02), 0x551111, 0.055, { emissive: 0x000000 }).name = 'led';
      g.getObjectByName('led').position.z = -0.075;
      return g;
    case 'box': // a car radio ripped out of a dashboard, wires and all
      add(new THREE.BoxGeometry(0.22, 0.07, 0.16), 0x2a2a2a, 0.04);
      add(new THREE.PlaneGeometry(0.2, 0.05).rotateY(Math.PI), 0xffffff, 0.04, label(['FM 88.1', '((SCAN))'], { bg: '#203020', fg: '#7f7', w: 64, h: 16 })).position.z = -0.081;
      add(new THREE.CylinderGeometry(0.004, 0.004, 0.25, 3).rotateZ(1.2), 0xc02020, 0.02).position.x = 0.15; // dangling wire
      return g;
    case 'camera': // a kids' toy camera
      add(new THREE.BoxGeometry(0.16, 0.1, 0.07), 0xf0c020, 0.06);
      add(new THREE.CylinderGeometry(0.03, 0.035, 0.04, 8).rotateX(Math.PI / 2), 0xd02020, 0.06).position.z = -0.05;
      add(new THREE.BoxGeometry(0.04, 0.025, 0.02), 0x88ccff, 0.12, { emissive: 0x112233 }).position.x = 0.05;
      return g;
    case 'flour':
      add(new THREE.BoxGeometry(0.2, 0.28, 0.12), 0xffffff, 0.14, label(['FLOUR', 'all purpose', '(ghosts)'], { bg: '#f4f0e6', fg: '#a05020' }));
      return g;
    case 'ruler': // 11 inches. Someone snapped an inch off.
      add(new THREE.BoxGeometry(0.04, 0.006, 0.28), 0xd8b060, 0.01, label(['|||||||||||'], { bg: '#d8b060', fg: '#333' }));
      return g;
    case 'vac': // Dale's yellow shop vac with a sad hose
      add(new THREE.CylinderGeometry(0.17, 0.15, 0.36, 10), 0xe0b020, 0.18);
      add(new THREE.CylinderGeometry(0.16, 0.17, 0.06, 10), 0x222222, 0.39);
      add(new THREE.PlaneGeometry(0.16, 0.08).rotateY(Math.PI), 0xffffff, 0.2, label(['DALE', 'DO NOT USE'], { w: 32, h: 16, bg: '#fff', fg: '#c00', font: 6 })).position.z = -0.171;
      { const hose = add(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6).rotateX(-1.1), 0x1a1a1a, 0.4); hose.position.z = -0.2; }
      add(new THREE.BoxGeometry(0.12, 0.04, 0.06), 0x333333, 0.52).position.z = -0.42; // nozzle
      return g;
    case 'ipad': // Dale's cracked iPad gaffer-taped to a selfie stick, red LIVE dot
      add(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 4), 0x222222, 0.45);
      add(new THREE.BoxGeometry(0.22, 0.16, 0.015), 0x111111, 0.95);
      add(new THREE.PlaneGeometry(0.2, 0.14).rotateY(Math.PI), 0xffffff, 0.95, { ...label(['● LIVE', '3 watching'], { bg: '#203048', fg: '#f44', w: 48, h: 32 }), emissive: 0x222222 }).position.z = -0.009;
      return g;
    case 'nametag': // his old HELLO sticker, mostly scratched out
      add(new THREE.PlaneGeometry(0.16, 0.11).rotateX(-Math.PI / 2), 0xffffff, 0.01, { ...label(['HELLO', 'my name is', '~#~X~#~'], { bg: '#f4f4f4', fg: '#c01818' }), side: THREE.DoubleSide, emissive: 0x202020 });
      return g;
  }
  switch (it.label) {
    case 'Flashlight': { // chunky, black, held together with duct tape
      const body = add(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 6).rotateX(Math.PI / 2), 0x1a1a1a, 0.06);
      add(new THREE.CylinderGeometry(0.06, 0.045, 0.07, 6).rotateX(Math.PI / 2), 0x2a2a2a, 0.06).position.z = -0.13;
      add(new THREE.CircleGeometry(0.05, 6).rotateY(Math.PI), 0xffffcc, 0.06, { emissive: 0x666633 }).position.z = -0.166; // lens faces forward
      add(new THREE.CylinderGeometry(0.038, 0.038, 0.05, 6).rotateX(Math.PI / 2), 0x9a9a9a, 0.06).position.z = 0.03; // tape
      void body; break;
    }
    case 'Walkie-Talkie':
      add(new THREE.BoxGeometry(0.08, 0.2, 0.045), 0x2e3a24, 0.1);
      add(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 4), 0x111111, 0.27).position.x = -0.025;
      add(new THREE.BoxGeometry(0.084, 0.04, 0.05), 0x9a9a9a, 0.06); // tape
      add(new THREE.BoxGeometry(0.03, 0.02, 0.01), 0xd02020, 0.17, { emissive: 0x400000 }).position.z = -0.025; // the light that means nothing
      break;
    case 'Rubber Duck': add(new THREE.BoxGeometry(0.3, 0.2, 0.22), 0xf0d020, 0.1); add(new THREE.SphereGeometry(0.1, 6, 5), 0xf0d020, 0.27).position.x = 0.08; add(new THREE.BoxGeometry(0.08, 0.04, 0.08), 0xe07010, 0.26).position.x = 0.2; break;
    case 'Casserole': add(new THREE.CylinderGeometry(0.25, 0.22, 0.14, 8), 0xd0d0d0, 0.07); add(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 8), 0xb06a30, 0.15); break;
    case 'Live Laugh Love Sign': add(new THREE.BoxGeometry(0.6, 0.25, 0.03), 0xffffff, 0.15, { map: labelTex(['Live Laugh', 'Love'], { bg: '#f4eadb', fg: '#6a4a8a', w: 64, h: 32, font: 9 }) }); break;
    case 'Garden Gnome': add(new THREE.CylinderGeometry(0.1, 0.13, 0.22, 6), 0x2050a0, 0.11); add(new THREE.SphereGeometry(0.08, 6, 5), 0xf0c8a0, 0.28); add(new THREE.ConeGeometry(0.09, 0.2, 6), 0xc02020, 0.42); break;
    case 'Scented Candle': add(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 8), 0xe8e0f0, 0.1); add(new THREE.SphereGeometry(0.03, 4, 3), 0xffcc55, 0.25, { emissive: 0xffaa00 }); break;
    case "Realtor's Headshot": add(new THREE.BoxGeometry(0.3, 0.38, 0.03), 0xffffff, 0.2, { map: labelTex(['DALE', ':)', 'SOLD!'], { bg: '#c8b070', fg: '#302010', w: 32, h: 48, font: 8 }) }); break;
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
  torch.position.set(0.25, 1.2, -0.3); torch.name = 'torch';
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

// Door panels (E opens/closes them). Returns [{ group, pivot }]; main.js swings pivot.rotation.y.
export function buildDoors(scene) {
  return DOORS.map((d) => {
    const pivot = new THREE.Group(), DW = 1.2, front = MAP[d.r][d.c] === 'F';
    const panel = new THREE.Mesh(new THREE.BoxGeometry(DW, 2.1, 0.08), front
      ? lam({ map: labelTex(['', 'FRONT', 'DOOR', '', '13'], { bg: '#4a2e1c', fg: '#c9a46a', h: 128 }) }) : lam({ color: 0x6a4428 }));
    panel.position.set(DW / 2, 1.05, 0); pivot.add(panel);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.18), lam({ color: 0xc0a040 }));
    knob.position.set(DW - 0.12, 1.0, 0); pivot.add(knob);
    // Hinge on one side of the doorway, in the middle of the wall's depth.
    const g = new THREE.Group(); g.add(pivot); pivot.position.x = -DW / 2;
    g.position.set(d.x, 0, d.z); if (d.along === 'x') g.rotation.y = Math.PI / 2;
    scene.add(g);
    return { group: g, pivot };
  });
}

// The van: rusty shell with the back doors hanging open, a busted CRT on a milk crate, gear boxes.
// Returns the TV screen's canvas; main.js draws the ghost readout on it.
function buildVan(scene, mat) {
  const paint = lam({ map: TEX.van() }), metal = lam({ color: 0x8a8478 }), dark = lam({ color: 0x2a2a2a });
  const box = (w, h, d, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); return o; };
  const cz = (VAN.z0 + VAN.z1) / 2, L = VAN.x1 - VAN.x0 + 1.6;
  // Sides: logo on the outside face only; bare dented metal inside. Box faces: +x -x +y -y +z -z.
  const inside = lam({ color: 0x4a4a44 });
  box(L, 2.2, 0.12, [metal, metal, metal, metal, inside, paint], VAN.x0 + L / 2 - 0.1, 1.25, VAN.z0 - 0.1);
  box(L, 2.2, 0.12, [metal, metal, metal, metal, paint, inside], VAN.x0 + L / 2 - 0.1, 1.25, VAN.z1 + 0.1);
  box(L, 0.1, VAN.z1 - VAN.z0 + 0.3, metal, VAN.x0 + L / 2 - 0.1, 2.35, cz);         // roof
  box(L, 0.15, VAN.z1 - VAN.z0 + 0.3, dark, VAN.x0 + L / 2 - 0.1, 0.1, cz);           // floor
  box(1.5, 1.6, 2.6, metal, VAN.x1 + 0.75, 1.0, cz);                                  // cab
  box(0.05, 0.6, 2.2, lam({ color: 0x223040, emissive: 0x050a10 }), VAN.x1 + 1.52, 1.5, cz); // windshield (cracked, probably)
  for (const [x, z] of [[VAN.x0 + 0.8, VAN.z0 - 0.15], [VAN.x0 + 0.8, VAN.z1 + 0.15], [VAN.x1 + 0.9, VAN.z0 - 0.15], [VAN.x1 + 0.9, VAN.z1 + 0.15]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.25, 8).rotateX(Math.PI / 2), dark); w.position.set(x, 0.38, z); scene.add(w);
  }
  box(1.1, 2.0, 0.06, paint, VAN.x0 - 0.45, 1.15, VAN.z0 - 0.5, -0.9); // back doors, swung wide open
  box(1.1, 2.0, 0.06, paint, VAN.x0 - 0.45, 1.15, VAN.z1 + 0.5, 0.9);
  box(0.12, 0.08, 0.3, lam({ color: 0xffeeaa, emissive: 0x555533 }), VAN.x1 + 1.55, 0.8, VAN.z0 + 0.3); // the one working headlight
  // Gear boxes on the floor by the wall, with Dale-grade labels.
  for (const [spots, text] of [[FLASH_SPOTS, ['FLASHLIGHTS', '(3 work)']], [WALKIE_SPOTS, ['WALKIES', '(mostly)']]]) {
    const x = (spots[0][0] + spots.at(-1)[0]) / 2;
    box(1.6, 0.06, 0.5, lam({ color: 0x9a7a4a }), x, 0.2, spots[0][1]);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.3), lam({ map: labelTex(text, { w: 96, h: 32, bg: '#c8a870', fg: '#222', font: 10 }) }));
    sign.position.set(x, 0.9, VAN.z1 - 0.02); sign.rotation.y = Math.PI; scene.add(sign);
  }
  // The ghost gear plank along the other wall.
  box(3.2, 0.06, 0.4, lam({ color: 0x7a5a3a }), 10.95, 0.2, 41.4);
  const gsign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), lam({ map: labelTex(['GHOST GEAR', "(don't tell Dale)"], { w: 112, h: 28, bg: '#c8a870', fg: '#222', font: 10 }) }));
  gsign.position.set(10.95, 1.0, VAN.z0 + 0.02); scene.add(gsign);
  // The busted monitor: a CRT on a milk crate, facing into the van.
  box(0.7, 0.8, 0.7, lam({ color: 0x2050a0 }), TV.x + 0.05, 0.4, TV.z);
  const body = box(0.55, 0.45, 0.5, lam({ color: 0x5a5448 }), TV.x + 0.05, 1.03, TV.z);
  const c = document.createElement('canvas'); c.width = 160; c.height = 120;
  const tex = new THREE.CanvasTexture(c); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.33), new THREE.MeshBasicMaterial({ map: tex }));
  screen.position.set(TV.x - 0.23, 1.04, TV.z); screen.rotation.y = -Math.PI / 2; scene.add(screen);
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), lam({ map: labelTex(['HIT SIDE', 'IF FUZZY'], { w: 48, h: 48, bg: '#f4e050', fg: '#222', font: 8 }) }));
  note.position.set(TV.x - 0.232, 1.2, TV.z + 0.2); note.rotation.y = -Math.PI / 2;
  const crt = new THREE.Group(); crt.add(body, screen, note); scene.add(crt); // one group so a smack can shake it
  // A sad street lamp by the curb.
  box(0.12, 4, 0.12, dark, 19, 2, 40.3);
  return { canvas: c, tex, crt };
}

// A pile of flour on the floor. With prints = his footprints walked through it.
const flourTex = (prints) => canvasTex(32, 32, (g, w, h) => {
  g.fillStyle = '#e8e4d8'; g.beginPath(); g.arc(16, 16, 15, 0, Math.PI * 2); g.fill();
  speckle(g, w, h, 40, '#d0ccc0');
  if (prints) { g.fillStyle = '#5a5040'; for (const [x, y, r] of [[10, 22, -0.3], [19, 13, 0.2], [13, 6, -0.2]]) { g.save(); g.translate(x, y); g.rotate(r); g.fillRect(-2, -4, 4, 7); g.fillRect(-2, -6, 1, 1); g.fillRect(0, -6, 1, 1); g.fillRect(2, -5, 1, 1); g.restore(); } }
});
export function flourMesh(prints) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: flourTex(prints), transparent: true, alphaTest: 0.5 }));
  m.position.y = 0.015;
  return m;
}
