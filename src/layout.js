// The house for sale, as a tile grid. Pure data + helpers, shared by game.js and house.js.
// '#' wall, 'D' doorway, 'F' front door (a wall), letters = room floor.
export const MAP = [
  '##################',
  '#GGGGG#KKKKK#BBBB#',
  '#GGGGG#KKKKK#BBBB#',
  '#GGGGGDKKKKK#BBBB#',
  '#GGGGG#KKKKK#BBBB#',
  '###D######D###D###',
  '#HHHHHHHHHHHHHHHH#',
  '###D########D##D##',
  '#LLLLLLLL#SSSS#AA#',
  '#LLLLLLLL#SSSS#AA#',
  '#LLLLLLLL#SSSS#AA#',
  '#LLLLLLLL#SSSS#AA#',
  '#LLLLLLLLDSSSS####',
  '######F###########',
];
export const ROOMS = { G: 'Garage', K: 'Kitchen', B: 'Bedroom', H: 'Hallway', L: 'Living Room', S: 'Study', A: 'Bathroom' };
export const T = 2.5; // tile size in meters
export const WALL_H = 2.8;
export const W = MAP[0].length, H = MAP.length;

export const tileAt = (x, z) => {
  const c = Math.floor(x / T), r = Math.floor(z / T);
  return r < 0 || r >= H || c < 0 || c >= W ? '#' : MAP[r][c];
};
export const solid = (ch) => ch === '#' || ch === 'F';
export const center = (c, r) => ({ x: (c + 0.5) * T, z: (r + 0.5) * T });

// Ritual circle in the middle of the living room; the book sits at its center.
export const CIRCLE = { x: 5 * T, z: 10.5 * T, r: 3.2 };
export const BOOK = { x: CIRCLE.x, z: CIRCLE.z };
export const SYMBOLS = ['EYE', 'HAND', 'MOON'];
export const SPOTS = SYMBOLS.map((name, i) => {
  const a = -Math.PI / 2 + i * (2 * Math.PI / 3);
  return { name, x: CIRCLE.x + Math.cos(a) * 2.4, z: CIRCLE.z + Math.sin(a) * 2.4 };
});
export const SPAWN = { x: 6.5 * T, z: 12.2 * T };

// Furniture boxes: [x, z, w, d, h, color, label]. Also used for collision.
export const FURNITURE = [
  [2.2 * T, 8.6 * T, 3.6, 1.2, 0.8, 0x6b4a3a, 'couch'],
  [8.6 * T, 1.4 * T, 3.0, 1.0, 0.95, 0x9a9a90, 'counter'],
  [11.6 * T, 1.5 * T, 1.0, 1.0, 2.0, 0xd8d8d0, 'fridge'],
  [15 * T, 1.6 * T, 2.2, 3.0, 0.6, 0x7a6a8a, 'bed'],
  [12 * T, 11.4 * T, 2.0, 1.0, 0.8, 0x5a4030, 'desk'],
  [16 * T, 11.2 * T, 1.0, 2.2, 0.6, 0xe8e8e8, 'bathtub'],
  [2.5 * T, 1.5 * T, 2.5, 1.2, 1.2, 0x7a6a4a, 'boxes'],
];
// Inner doorways ('D'). `along`: the axis you walk through it on. `rooms`: the room on each side
// ([-1 side, +1 side] along that axis).
export const DOORS = [];
for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
  if (MAP[r][c] !== 'D') continue;
  const along = ROOMS[MAP[r - 1]?.[c]] ? 'z' : 'x';
  const rooms = along === 'z' ? [MAP[r - 1][c], MAP[r + 1][c]] : [MAP[r][c - 1], MAP[r][c + 1]];
  DOORS.push({ id: DOORS.length, c, r, ...center(c, r), along, rooms });
}
export const doorAt = (x, z) => DOORS.findIndex((d) => d.c === Math.floor(x / T) && d.r === Math.floor(z / T));

const PAD = 0.3; // player radius
// closed: Set of door ids that are shut (stuck). The ghost ignores doors; players don't.
export const blocked = (x, z, closed) => {
  for (const [dx, dz] of [[PAD, 0], [-PAD, 0], [0, PAD], [0, -PAD], [PAD, PAD], [-PAD, -PAD], [PAD, -PAD], [-PAD, PAD]]) {
    if (solid(tileAt(x + dx, z + dz))) return true;
    if (closed?.size && closed.has(doorAt(x + dx, z + dz))) return true;
  }
  for (const [fx, fz, w, d] of FURNITURE)
    if (Math.abs(x - fx) < w / 2 + PAD && Math.abs(z - fz) < d / 2 + PAD) return true;
  return false;
};

// Floor tiles where loot can spawn: any room but the living room, not doorways, not under furniture.
export function lootTiles() {
  const out = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = MAP[r][c];
    if (!ROOMS[ch] || ch === 'L') continue;
    const p = center(c, r);
    if (!blocked(p.x, p.z)) out.push({ ...p, room: ch });
  }
  return out;
}

// Player looks: shirt color, hat, face. Picked in the menu, sent as indexes.
export const LOOKS = {
  colors: [0xd06030, 0x3080c0, 0x40a050, 0xb040b0, 0xc0b030, 0x30b0b0, 0xe0e0e0, 0x303030],
  hats: ['None', 'Cap', 'Party hat', 'Beanie', 'Traffic cone', 'Cooking pot', 'Paper crown'],
  faces: ['Plain', 'Sunglasses', 'Mustache', 'Clown nose'],
};
// Untrusted input: clamp each index into range.
export const cleanLook = (l, i = 0) => {
  const n = (v, max, d) => (Number.isInteger(v) && v >= 0 && v < max ? v : d);
  return { c: n(l?.c, LOOKS.colors.length, i % LOOKS.colors.length), h: n(l?.h, LOOKS.hats.length, 0), f: n(l?.f, LOOKS.faces.length, 0) };
};
