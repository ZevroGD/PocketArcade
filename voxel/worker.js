// Cubeland terrain worker: generates a 16x16 column chunk and meshes only the faces you can see.
const S = 16, HMAX = 64, SEA = 20, P = 18;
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
const GRASS = [.36, .62, .24], DIRT = [.45, .31, .2], STONE = [.5, .5, .54], SAND = [.82, .76, .52], SNOW = [.93, .95, 1];
const topCol = h => h <= SEA + 1 ? SAND : h >= 46 ? SNOW : GRASS;
const midCol = h => h <= SEA + 1 ? SAND : h >= 46 ? STONE : DIRT;

function build(cx, cz) {
  const ox = cx * S, oz = cz * S, H = new Uint8Array(P * P), v = [];
  for (let z = -1; z <= S; z++) for (let x = -1; x <= S; x++) H[(x + 1) + (z + 1) * P] = heightAt(ox + x, oz + z);
  const hh = (x, z) => H[(x + 1) + (z + 1) * P];
  const quad = (a, b, c, d, col, sh, wx, wz, y) => {
    const k = sh * (.9 + .1 * hash(wx, wz, y)), r = col[0] * k, g = col[1] * k, bl = col[2] * k;
    for (const p of [a, b, c, a, c, d]) v.push(p[0], p[1], p[2], r, g, bl);
  };
  const DIRS = [[-1, 0, .8], [1, 0, .8], [0, -1, .65], [0, 1, .65]];
  for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
    const h = hh(x, z), wx = ox + x, wz = oz + z;
    quad([wx, h + 1, wz], [wx + 1, h + 1, wz], [wx + 1, h + 1, wz + 1], [wx, h + 1, wz + 1], topCol(h), 1, wx, wz, h);
    for (const [dx, dz, sh] of DIRS) {
      const lo = hh(x + dx, z + dz) + 1;
      if (lo > h) continue;
      const bands = [[h, h, topCol(h)], [Math.max(lo, h - 3), h - 1, midCol(h)], [lo, h - 4, STONE]];
      for (const [y0, y1, col] of bands) {
        if (y0 > y1) continue;
        const t = y1 + 1;
        let q;
        if (dx === -1) q = [[wx, y0, wz], [wx, y0, wz + 1], [wx, t, wz + 1], [wx, t, wz]];
        else if (dx === 1) q = [[wx + 1, y0, wz + 1], [wx + 1, y0, wz], [wx + 1, t, wz], [wx + 1, t, wz + 1]];
        else if (dz === -1) q = [[wx + 1, y0, wz], [wx, y0, wz], [wx, t, wz], [wx + 1, t, wz]];
        else q = [[wx, y0, wz + 1], [wx + 1, y0, wz + 1], [wx + 1, t, wz + 1], [wx, t, wz + 1]];
        quad(q[0], q[1], q[2], q[3], col, sh, wx, wz, y0);
      }
    }
  }
  return {mesh: new Float32Array(v), H};
}
self.onmessage = e => {
  const {cx, cz} = e.data, r = build(cx, cz);
  self.postMessage({cx, cz, mesh: r.mesh, H: r.H}, [r.mesh.buffer, r.H.buffer]);
};
