// Cubeland worker: rebuilds a chunk's blocks from terrain + player edits, then meshes the visible faces.
const S = 16, HMAX = 64, SEA = 20, P = 18, LAYER = P * P;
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
// block ids: 1 grass, 2 dirt, 3 stone, 4 sand, 5 snow, 6 brick, 7 planks, 8 lamp
const COL = [null, [.36,.62,.24], [.45,.31,.2], [.5,.5,.54], [.82,.76,.52], [.93,.95,1], [.7,.25,.2], [.72,.55,.32], [.98,.86,.45]];
const topId = h => h <= SEA + 1 ? 4 : h >= 46 ? 5 : 1, midId = h => h <= SEA + 1 ? 4 : h >= 46 ? 3 : 2;
const FACES = [[-1,0,0,.8], [1,0,0,.8], [0,0,-1,.65], [0,0,1,.65], [0,1,0,1], [0,-1,0,.5]];
const Q = [[[0,0,0],[0,0,1],[0,1,1],[0,1,0]], [[1,0,1],[1,0,0],[1,1,0],[1,1,1]], [[1,0,0],[0,0,0],[0,1,0],[1,1,0]],
           [[0,0,1],[1,0,1],[1,1,1],[0,1,1]], [[0,1,0],[1,1,0],[1,1,1],[0,1,1]], [[0,0,1],[1,0,1],[1,0,0],[0,0,0]]];

function build(cx, cz, edits) {
  const ox = cx * S, oz = cz * S, B = new Uint8Array(LAYER * HMAX), v = [];
  for (let z = -1; z <= S; z++) for (let x = -1; x <= S; x++) {
    const h = heightAt(ox + x, oz + z), base = (x + 1) + (z + 1) * P;
    for (let y = 0; y <= h; y++) B[base + y * LAYER] = y === h ? topId(h) : y >= h - 3 ? midId(h) : 3;
  }
  for (let i = 0; i < edits.length; i += 4) {
    const x = edits[i] - ox, y = edits[i + 1], z = edits[i + 2] - oz;
    if (x >= -1 && x <= S && z >= -1 && z <= S && y >= 0 && y < HMAX) B[(x + 1) + (z + 1) * P + y * LAYER] = edits[i + 3];
  }
  const get = (x, y, z) => y < 0 ? 1 : y >= HMAX ? 0 : B[(x + 1) + (z + 1) * P + y * LAYER];
  for (let y = 0; y < HMAX; y++) for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const id = get(x, y, z); if (!id) continue;
    const wx = ox + x, wz = oz + z, c = COL[id];
    for (let f = 0; f < 6; f++) {
      const [dx, dy, dz, sh] = FACES[f];
      if (get(x + dx, y + dy, z + dz)) continue;
      const k = sh * (.9 + .1 * hash(wx, wz, y * 8 + f)), r = c[0] * k, g = c[1] * k, b = c[2] * k, q = Q[f];
      for (const i of [0, 1, 2, 0, 2, 3]) v.push(wx + q[i][0], y + q[i][1], wz + q[i][2], r, g, b);
    }
  }
  return {mesh: new Float32Array(v), B};
}
self.onmessage = e => {
  const {cx, cz, ver, edits} = e.data, r = build(cx, cz, edits);
  self.postMessage({cx, cz, ver, mesh: r.mesh, B: r.B}, [r.mesh.buffer, r.B.buffer]);
};
