// The house for sale, as a tile grid. Pure data + helpers, shared by game.js and house.js.
// '#' wall, 'D' doorway, 'F' front door, 'X' yard fence (outer bounds), letters = room floor.
// The crew starts outside, in the van on the street (rows below the house).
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
  'XYYYYYYYYYYYYYYYYX',
  'XYYYYYYYYYYYYYYYYX',
  'XRRRRRRRRRRRRRRRRX',
  'XRRRRRRRRRRRRRRRRX',
  'XXXXXXXXXXXXXXXXXX',
];
export const ROOMS = { G: 'Garage', K: 'Kitchen', B: 'Bedroom', H: 'Hallway', L: 'Living Room', S: 'Study', A: 'Bathroom', Y: 'Front Yard', R: 'Street' };
const HOUSE = new Set('GKBHLSADF'); // tiles that count as inside the house (doorways included)
export const T = 2.5; // tile size in meters
export const WALL_H = 2.8;
export const W = MAP[0].length, H = MAP.length;

export const tileAt = (x, z) => {
  const c = Math.floor(x / T), r = Math.floor(z / T);
  return r < 0 || r >= H || c < 0 || c >= W ? '#' : MAP[r][c];
};
export const solid = (ch) => ch === '#' || ch === 'X';
export const inHouse = (p) => HOUSE.has(tileAt(p.x, p.z));
export const center = (c, r) => ({ x: (c + 0.5) * T, z: (r + 0.5) * T });

// Ritual circle in the middle of the living room; the book sits at its center.
export const CIRCLE = { x: 5 * T, z: 10.5 * T, r: 3.2 };
export const BOOK = { x: CIRCLE.x, z: CIRCLE.z };
export const SYMBOLS = ['EYE', 'HAND', 'MOON'];
export const SPOTS = SYMBOLS.map((name, i) => {
  const a = -Math.PI / 2 + i * (2 * Math.PI / 3);
  return { name, x: CIRCLE.x + Math.cos(a) * 2.4, z: CIRCLE.z + Math.sin(a) * 2.4 };
});
// The crew's van, parked on the street with its back doors open toward the yard (west end).
// Inside: the busted monitor (TV) and the walkie shelf. Sitting in it restores sanity; the ghost won't go in.
const VAN_Z0 = 41.1, VAN_Z1 = 43.5;
export const VAN = { x0: 9, x1: 14, z0: VAN_Z0, z1: VAN_Z1 };
export const inVan = (p) => p.x > VAN.x0 - 0.2 && p.x < VAN.x1 && p.z > VAN.z0 && p.z < VAN.z1;
export const TV = { x: 13.5, z: 41.55 };
export const WALKIE_SPOTS = [[12.2, 43.25], [12.55, 43.25], [12.9, 43.25], [13.25, 43.25]];
export const FLASH_SPOTS = [[10.0, 43.25], [10.35, 43.25], [10.7, 43.25], [11.05, 43.25]];
// The ghost-hunting junk, on a plank along the other van wall (the shop vac stands by the doors).
export const GEAR_SPOTS = [[9.7, 41.4], [10.2, 41.4], [10.7, 41.4], [11.2, 41.4], [11.7, 41.4], [12.2, 41.4], [9.35, 42.85], [9.35, 42.15]];
export const SPAWN = { x: 11.3, z: 42.3 };

// Closets you can hide in, against a wall: [x, z, w, d, faceX, faceZ] (face = direction the doors open toward).
const CLOSET_DEFS = [
  [42.05, 10.3, 0.8, 1.3, -1, 0], // bedroom
  [26.5, 20.45, 1.3, 0.8, 0, 1],  // study
  [2.95, 9, 0.8, 1.3, 1, 0],      // garage
  [40.6, 15.45, 1.2, 0.8, 0, 1],  // end of the hallway
];
// Furniture boxes: [x, z, w, d, h, color, label]. Also used for collision.
export const FURNITURE = [
  [2.2 * T, 8.6 * T, 3.6, 1.2, 0.8, 0x6b4a3a, 'couch'],
  [8.6 * T, 1.4 * T, 3.0, 1.0, 0.95, 0x9a9a90, 'counter'],
  [11.6 * T, 1.5 * T, 1.0, 1.0, 2.0, 0xd8d8d0, 'fridge'],
  [15 * T, 1.6 * T, 2.2, 3.0, 0.6, 0x7a6a8a, 'bed'],
  [12 * T, 11.4 * T, 2.0, 1.0, 0.8, 0x5a4030, 'desk'],
  [16 * T, 11.2 * T, 1.0, 2.2, 0.6, 0xe8e8e8, 'bathtub'],
  [2.5 * T, 1.5 * T, 2.5, 1.2, 1.2, 0x7a6a4a, 'boxes'],
  ...CLOSET_DEFS.map(([x, z, w, d]) => [x, z, w, d, 2.1, 0x4a3426, 'closet']),
  // The van: side walls and the cab block (drawn by house.js, not as plain boxes).
  [11.8, VAN_Z0 - 0.1, 6.6, 0.2, 2.2, 0, 'van'],
  [11.8, VAN_Z1 + 0.1, 6.6, 0.2, 2.2, 0, 'van'],
  [14.75, (VAN_Z0 + VAN_Z1) / 2, 1.5, 2.6, 2.2, 0, 'van'],
  [13.55, 41.55, 0.7, 0.7, 0.8, 0, 'van'], // the monitor's milk crate
];
// Each closet: where you stand to use it (in front of its doors).
export const CLOSETS = CLOSET_DEFS.map(([x, z, w, d, fx, fz], id) => ({ id, x, z, w, d, fx: x + fx * (w / 2 + 0.6), fz: z + fz * (d / 2 + 0.6), face: [fx, fz] }));
// Inner doorways ('D'). `along`: the axis you walk through it on. `rooms`: the room on each side
// ([-1 side, +1 side] along that axis).
export const DOORS = [];
for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
  if (MAP[r][c] !== 'D' && MAP[r][c] !== 'F') continue;
  const along = ROOMS[MAP[r - 1]?.[c]] ? 'z' : 'x';
  const rooms = along === 'z' ? [MAP[r - 1][c], MAP[r + 1][c]] : [MAP[r][c - 1], MAP[r][c + 1]];
  DOORS.push({ id: DOORS.length, c, r, ...center(c, r), along, rooms });
}
export const FRONT_DOOR = () => DOORS.find((d) => MAP[d.r][d.c] === 'F').id;
export const doorAt = (x, z) => DOORS.findIndex((d) => d.c === Math.floor(x / T) && d.r === Math.floor(z / T));

const PAD = 0.3; // player radius
// closed: Set of door ids that are shut. The ghost ignores doors; players don't.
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
    if (!ROOMS[ch] || ch === 'L' || !HOUSE.has(ch)) continue;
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
