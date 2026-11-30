// Cubeland worker: rebuilds a chunk's blocks (terrain + trees + player edits) and meshes the visible faces
// with textures and soft ambient occlusion.
const S = 16, HMAX = 64, SEA = 20, P = 18, LAYER = P * P, E = .01;
const hash = (x, z, s) => { let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(s, 2147483629)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const vnoise = (x, z) => {
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(x0, z0, 1), b = hash(x0 + 1, z0, 1), c = hash(x0, z0 + 1, 1), d = hash(x0 + 1, z0 + 1, 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
};
const heightAt = (x, z) => {
  x += 1200; z += 900; // world offset: dry land with hills around the spawn point
  let n = 0, amp = .5, f = .012;
  for (let i = 0; i < 4; i++) { n += vnoise(x * f, z * f) * amp; amp *= .5; f *= 2; }
  return Math.max(1, Math.min(HMAX - 2, Math.floor(8 + Math.pow(n / .9375, 1.7) * 52)));
};
// block ids: 1 grass, 2 dirt, 3 stone, 4 sand, 5 snow, 6 brick, 7 planks, 8 lamp, 9 log, 10 leaves
const TILE = [null, [0,1,2], [2,2,2], [3,3,3], [4,4,4], [5,5,5], [6,6,6], [7,7,7], [8,8,8], [10,9,10], [11,11,11]]; // [top, side, bottom] atlas tiles
const topId = h => h <= SEA + 1 ? 4 : h >= 46 ? 5 : 1, midId = h => h <= SEA + 1 ? 4 : h >= 46 ? 3 : 2;
const FACES = [[-1,0,0,.8], [1,0,0,.8], [0,0,-1,.7], [0,0,1,.7], [0,1,0,1], [0,-1,0,.5]];
const Q = [[[0,0,0],[0,0,1],[0,1,1],[0,1,0]], [[1,0,1],[1,0,0],[1,1,0],[1,1,1]], [[1,0,0],[0,0,0],[0,1,0],[1,1,0]],
           [[0,0,1],[1,0,1],[1,1,1],[0,1,1]], [[0,1,0],[1,1,0],[1,1,1],[0,1,1]], [[0,0,1],[1,0,1],[1,0,0],[0,0,0]]];
const AOT = [.45, .65, .82, 1];

function addTrees(B, ox, oz) {
  for (let wz = oz - 3; wz <= oz + S + 2; wz++) for (let wx = ox - 3; wx <= ox + S + 2; wx++) {
    if (hash(wx, wz, 9) > .012) continue;
    const h = heightAt(wx, wz); if (h <= SEA + 2 || h >= 44) continue;
    const top = h + 4 + Math.floor(hash(wx, wz, 10) * 3);
    const set = (x, y, z, id, onlyAir) => {
      const lx = x - ox, lz = z - oz; if (lx < -1 || lx > S || lz < -1 || lz > S || y < 0 || y >= HMAX) return;
      const i = (lx + 1) + (lz + 1) * P + y * LAYER; if (!onlyAir || !B[i]) B[i] = id;
    };
    for (let y = h + 1; y <= top; y++) set(wx, y, wz, 9, false);
    for (let dy = -2; dy <= 1; dy++) {
      const r = dy <= -1 ? 2 : 1;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (r === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 && hash(wx + dx, wz + dz, 11 + dy) < .5) continue;
        if (dx === 0 && dz === 0 && dy <= 0) continue;
        set(wx + dx, top + dy, wz + dz, 10, true);
      }
    }
  }
}

function build(cx, cz, edits) {
  const ox = cx * S, oz = cz * S, B = new Uint8Array(LAYER * HMAX), v = [];
  for (let z = -1; z <= S; z++) for (let x = -1; x <= S; x++) {
    const h = heightAt(ox + x, oz + z), base = (x + 1) + (z + 1) * P;
    for (let y = 0; y <= h; y++) B[base + y * LAYER] = y === h ? topId(h) : y >= h - 3 ? midId(h) : 3;
  }
  addTrees(B, ox, oz);
  for (let i = 0; i < edits.length; i += 4) {
    const x = edits[i] - ox, y = edits[i + 1], z = edits[i + 2] - oz;
    if (x >= -1 && x <= S && z >= -1 && z <= S && y >= 0 && y < HMAX) B[(x + 1) + (z + 1) * P + y * LAYER] = edits[i + 3];
  }
  const get = (x, y, z) => y < 0 ? 1 : y >= HMAX ? 0 : B[(x + 1) + (z + 1) * P + y * LAYER];
  const occ = (x, y, z) => get(x, y, z) ? 1 : 0;
  for (let y = 0; y < HMAX; y++) for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const id = get(x, y, z); if (!id) continue;
    const wx = ox + x, wz = oz + z, T = TILE[id];
    for (let f = 0; f < 6; f++) {
      const [dx, dy, dz, sh] = FACES[f];
      if (get(x + dx, y + dy, z + dz)) continue;
      const q = Q[f], t = T[f === 4 ? 0 : f === 5 ? 2 : 1], tc = t & 3, tr = t >> 2, vs = [], ao = [];
      for (let i = 0; i < 4; i++) {
        const [cx_, cy, cz_] = q[i], s = [dx ? 0 : cx_ ? 1 : -1, dy ? 0 : cy ? 1 : -1, dz ? 0 : cz_ ? 1 : -1], ax = [0, 1, 2].filter(k => s[k]);
        const o1 = [0, 0, 0], o2 = [0, 0, 0]; o1[ax[0]] = s[ax[0]]; o2[ax[1]] = s[ax[1]];
        const s1 = occ(x + dx + o1[0], y + dy + o1[1], z + dz + o1[2]), s2 = occ(x + dx + o2[0], y + dy + o2[1], z + dz + o2[2]);
        const c = occ(x + dx + o1[0] + o2[0], y + dy + o1[1] + o2[1], z + dz + o1[2] + o2[2]);
        const a = s1 && s2 ? 0 : 3 - (s1 + s2 + c); ao.push(a);
        const inU = f < 2 ? cz_ : cx_, inV = f < 4 ? 1 - cy : cz_;
        vs.push([wx + cx_, y + cy, wz + cz_, (tc + (inU ? 1 - E : E)) / 4, (tr + (inV ? 1 - E : E)) / 4, id === 8 ? 11 : sh * AOT[a]]);
      }
      const order = ao[0] + ao[2] >= ao[1] + ao[3] ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
      for (const i of order) v.push(...vs[i]);
    }
  }
  return {mesh: new Float32Array(v), B};
}
self.onmessage = e => {
  const {cx, cz, ver, edits} = e.data, r = build(cx, cz, edits);
  self.postMessage({cx, cz, ver, mesh: r.mesh, B: r.B}, [r.mesh.buffer, r.B.buffer]);
};
