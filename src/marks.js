// Low-poly landmark builders. 1 unit = 10 m, front faces +z.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const C = (x) => new T.Color(x);
const SNOW = '#f4f7ff',
  RED = '#b3222e',
  BRICK = '#a8402f',
  GOLD = 'gold',
  CREAM = '#f0dfb8',
  WHITE = '#f3f1ec',
  GREEN = '#2f7a58',
  DARK = '#3b3f55',
  WOOD = '#8a5633';
export const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

export class B {
  constructor() {
    this.lit = [];
    this.gold = [];
    this.em = [];
    this.pts = [];
  }
  add(g, c, x, y, z, o = {}) {
    if (o.rx) g.rotateX(o.rx);
    if (o.rz) g.rotateZ(o.rz);
    if (o.ry) g.rotateY(o.ry);
    g.translate(x, y, z);
    if (g.index) g = g.toNonIndexed();
    if (o.flat) g.computeVertexNormals();
    g.deleteAttribute('uv');
    const n = g.attributes.position.count,
      a = new Float32Array(n * 3),
      p = g.attributes.position;
    const base = c === GOLD ? C('#ffbe3d') : typeof c === 'function' ? null : C(c);
    for (let i = 0; i < n; i += 3) {
      const k =
        base ||
        C(
          c(
            (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3 - x,
            (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 - y,
            (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3 - z,
          ),
        );
      for (let j = 0; j < 3; j++) k.toArray(a, (i + j) * 3);
    }
    g.setAttribute('color', new T.BufferAttribute(a, 3));
    (o.em ? this.em : c === GOLD ? this.gold : this.lit).push(g);
    return this;
  }
  box(x, y, z, w, h, d, c, o) {
    return this.add(new T.BoxGeometry(w, h, d), c, x, y + h / 2, z, o);
  }
  cyl(x, y, z, r, h, c, o = {}) {
    const s = o.s || 18;
    return this.add(new T.CylinderGeometry(o.rt ?? r, r, h, s), c, x, y + h / 2, z, { flat: s <= 8, ...o });
  }
  cone(x, y, z, r, h, c, o = {}) {
    return this.cyl(x, y, z, r, h, c, { ...o, rt: 0.001 });
  }
  pyr(x, y, z, w, h, c, o = {}) {
    return this.cyl(x, y, z, w * 0.7071, h, c, { rt: 0.001, s: 4, ry: Math.PI / 4, ...o });
  }
  sph(x, y, z, r, c, o = {}) {
    return this.add(new T.SphereGeometry(r, 18, 12, 0, 6.2832, 0, o.half ? Math.PI / 2 : Math.PI), c, x, y, z, o);
  }
  onion(x, y, z, r, c, o = {}) {
    const pr = [
      [0.62, 0],
      [0.86, 0.16],
      [1, 0.42],
      [0.98, 0.66],
      [0.8, 0.95],
      [0.5, 1.25],
      [0.24, 1.5],
      [0.1, 1.75],
      [0.02, 2.05],
    ].map((q) => new T.Vector2(q[0] * r, q[1] * r * (o.tall || 1)));
    this.add(new T.LatheGeometry(pr, 20), c, x, y, z);
    const t = y + 2 * r * (o.tall || 1);
    this.box(x, t, z, 0.09 * r + 0.03, r * 0.75, 0.09 * r + 0.03, GOLD);
    this.box(x, t + r * 0.4, z, r * 0.42, 0.08 * r + 0.02, 0.05, GOLD);
    return this;
  }
  roof(x, y, z, w, h, d, c, o = {}) {
    // gable, ridge along x
    const g = new T.CylinderGeometry(1, 1, w, 3);
    g.rotateX(-Math.PI / 2);
    g.rotateY(Math.PI / 2);
    g.computeBoundingBox();
    const b = g.boundingBox,
      s = b.getSize(new T.Vector3());
    g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    g.scale(w / s.x, h / s.y, d / s.z);
    return this.add(g, c, x, y, z, { flat: 1, ...o });
  }
  vault(x, y, z, w, r, c, o = {}) {
    const g = new T.CylinderGeometry(r, r, w, 18, 1, false, 0, Math.PI);
    g.rotateZ(Math.PI / 2);
    g.rotateX(o.flip ? Math.PI : 0);
    return this.add(g, c, x, y, z, o);
  }
  arch(x, y, z, r, t, d, c, o = {}) {
    // half ring in xy plane
    const s = new T.Shape();
    s.absarc(0, 0, r + t, 0, Math.PI);
    s.absarc(0, 0, r, Math.PI, 0, true);
    const g = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 16 });
    g.translate(0, 0, -d / 2);
    return this.add(g, c, x, y, z, o);
  }
  tor(x, y, z, r, t, c, o = {}) {
    return this.add(new T.TorusGeometry(r, t, 8, 48), c, x, y, z, o);
  }
  glow(x, y, z, c = '#ffd27a', s = 1) {
    this.pts.push([x, y, z, c, s]);
    return this;
  }
  wins(x, y, z, w, h, nx, ny, o = {}) {
    // lit windows on a +z (or side) wall
    const c = o.c || '#ffd98a',
      ww = o.ww || (w / nx) * 0.45,
      hh = o.hh || (h / ny) * 0.55;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const u = ((i + 0.5) / nx) * w - w / 2,
          v = y + ((j + 0.5) / ny) * h;
        if (o.side) this.add(new T.BoxGeometry(0.08, hh, ww), c, x, v, z + u, { em: 1 });
        else this.add(new T.BoxGeometry(ww, hh, 0.08), c, x + u, v, z, { em: 1 });
      }
    return this;
  }
  tree(x, z, s = 1, lights = 0, y = 0) {
    this.cyl(x, y, z, 0.16 * s, 0.6 * s, WOOD, { s: 6 });
    for (let i = 0; i < 3; i++) {
      this.cone(x, y + (0.45 + i * 0.75) * s, z, (1.05 - i * 0.27) * s, 1.25 * s, '#1f6b4c', { s: 10 });
      this.cone(x, y + (0.95 + i * 0.75) * s, z, (0.66 - i * 0.19) * s, 0.78 * s, SNOW, { s: 10 });
    }
    if (lights) {
      for (let i = 0; i < lights; i++) {
        const f = i / lights,
          a = i * 2.4,
          r = (1.08 - f * 0.95) * s;
        this.glow(
          x + Math.cos(a) * r,
          y + (0.6 + f * 2.5) * s,
          z + Math.sin(a) * r,
          ['#ffd45e', '#ff5b5b', '#7fe3ff', '#fff2c8'][i % 4],
          0.55 + s * 0.07,
        );
      }
      this.sph(x, y + 3.35 * s, z, 0.16 * s, '#ffe27a', { em: 1 }).glow(x, y + 3.35 * s, z, '#ffdf70', 1.2 + s * 0.35);
    }
    return this;
  }
  bare(x, z, s = 1) {
    this.cyl(x, 0, z, 0.12 * s, 1.5 * s, '#5b4438', { s: 5, rt: 0.06 * s });
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26;
      this.add(
        new T.CylinderGeometry(0.02 * s, 0.06 * s, 1.3 * s, 4),
        '#6b5245',
        x + Math.cos(a) * 0.35 * s,
        (1.6 + (i % 2) * 0.25) * s,
        z + Math.sin(a) * 0.35 * s,
        { rz: -Math.cos(a) * 0.6, rx: Math.sin(a) * 0.6 },
      );
    }
    return this;
  }
  house(x, z, w, h, d, c, o = {}) {
    this.box(x, 0, z, w, h, d, c);
    this.roof(x, h, z, w * 1.04, o.r || h * 0.4, d * 1.08, o.snow === 0 ? '#5b6b74' : SNOW);
    this.box(x + w * 0.3, h, z, w * 0.08, h * 0.5, w * 0.08, '#8b5a48');
    this.wins(
      x,
      h * 0.08,
      z + d / 2 + 0.02,
      w * 0.9,
      h * 0.85,
      o.nx || Math.max(2, Math.round(w / 1.1)),
      o.ny || Math.max(1, Math.round(h / 1.3)),
    );
    return this;
  }
  stall(x, z, c, ry = 0) {
    const f = (a, b) => [x + a * Math.cos(ry) + b * Math.sin(ry), z - a * Math.sin(ry) + b * Math.cos(ry)];
    this.box(x, 0, z, 1.7, 1, 1.2, WOOD, { ry });
    this.roof(x, 1, z, 2, 0.75, 1.6, c, { ry });
    let [a, b] = f(0, 0.63);
    this.add(new T.BoxGeometry(1.3, 0.5, 0.06), '#ffcf70', a, 0.65, b, { ry, em: 1 });
    for (let i = 0; i < 4; i++) {
      [a, b] = f(-0.8 + i * 0.53, 0.85);
      this.glow(a, 1.05, b, '#ffd27a', 0.55);
    }
    return this;
  }
  lamp(x, z, h = 1.7) {
    this.cyl(x, 0, z, 0.06, h, '#2c2f40', { s: 6 });
    this.sph(x, h, z, 0.15, '#ffe3a0', { em: 1 });
    this.glow(x, h, z, '#ffcf7a', 1.3);
    return this;
  }
  person(x, z, c, s = 0.5) {
    this.cone(x, 0, z, 0.34 * s, 1.3 * s, c, { s: 8 });
    this.sph(x, 1.35 * s, z, 0.24 * s, '#f1c9a5');
    this.sph(x, 1.5 * s, z, 0.2 * s, c);
    return this;
  }
  garland(a, b, n = 12, sag = 0.6, cs = ['#ffd45e']) {
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      this.glow(
        a[0] + (b[0] - a[0]) * f,
        a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * sag,
        a[2] + (b[2] - a[2]) * f,
        cs[i % cs.length],
        0.5,
      );
    }
    return this;
  }
  build(M) {
    const g = new T.Group();
    for (const [k, m] of [
      ['lit', M.lit],
      ['gold', M.gold],
      ['em', M.em],
    ])
      if (this[k].length) {
        const me = new T.Mesh(
          mergeGeometries(
            this[k].map((q) => {
              for (const n of Object.keys(q.attributes)) if (!['position', 'normal', 'color'].includes(n)) q.deleteAttribute(n);
              return q;
            }),
          ),
          m,
        );
        me.castShadow = k !== 'em';
        me.receiveShadow = k === 'lit';
        g.add(me);
      }
    if (this.pts.length) {
      const q = new T.BufferGeometry();
      q.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          this.pts.flatMap((p) => p.slice(0, 3)),
          3,
        ),
      );
      q.setAttribute(
        'color',
        new T.Float32BufferAttribute(
          this.pts.flatMap((p) => C(p[3]).toArray()),
          3,
        ),
      );
      q.setAttribute(
        'size',
        new T.Float32BufferAttribute(
          this.pts.map((p) => p[4]),
          1,
        ),
      );
      const pt = new T.Points(q, M.pts);
      pt.renderOrder = 5;
      g.add(pt);
    }
    return g;
  }
}

const crenel = (b, x, y, z, w, n, c, side) => {
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n) * w - w / 2;
    side ? b.box(x, y, z + u, 0.4, 0.45, (w / n) * 0.5, c) : b.box(x + u, y, z, (w / n) * 0.5, 0.45, 0.4, c);
  }
};
function kremTower(b, x, z, s, c = BRICK) {
  b.box(x, 0, z, 3 * s, 5 * s, 3 * s, c);
  b.box(x, 5 * s, z, 3.3 * s, 0.35 * s, 3.3 * s, WHITE);
  b.box(x, 5.3 * s, z, 2.1 * s, 2.4 * s, 2.1 * s, c);
  for (const q of [
    [-1.35, -1.35],
    [1.35, -1.35],
    [-1.35, 1.35],
    [1.35, 1.35],
  ])
    b.pyr(x + q[0] * s, 5.3 * s, z + q[1] * s, 0.45 * s, 1.2 * s, WHITE);
  b.cyl(x, 6.55 * s, z + 1.08 * s, 0.75 * s, 0.12, '#20222e', { rx: 0 });
  b.add(new T.CylinderGeometry(0.78 * s, 0.78 * s, 0.14, 24), '#1d2030', x, 6.5 * s, z + 1.06 * s, { rx: Math.PI / 2 });
  b.add(new T.TorusGeometry(0.78 * s, 0.07 * s, 6, 24), GOLD, x, 6.5 * s, z + 1.14 * s);
  b.box(x, 6.5 * s, z + 1.16 * s, 0.07 * s, 0.5 * s, 0.05, GOLD);
  b.box(x + 0.18 * s, 6.45 * s, z + 1.16 * s, 0.4 * s, 0.07 * s, 0.05, GOLD);
  b.box(x, 7.7 * s, z, 1.5 * s, 0.9 * s, 1.5 * s, WHITE);
  b.cyl(x, 8.6 * s, z, 1 * s, 3.4 * s, GREEN, { rt: 0.08, s: 8 });
  b.sph(x, 12.3 * s, z, 0.34 * s, '#ff3b3b', { em: 1 });
  b.glow(x, 12.3 * s, z, '#ff4a4a', 3 * s);
  b.arch(x, 1.3 * s, z + 1.55 * s, 0.7 * s, 0.22 * s, 0.2, WHITE);
  b.box(x, 0, z + 1.52 * s, 1.4 * s, 1.3 * s, 0.1, '#33222a');
}
function wall(b, x, z, w, h = 2.4, side) {
  side ? b.box(x, 0, z, 0.8, h, w, BRICK) : b.box(x, 0, z, w, h, 0.8, BRICK);
  crenel(b, x, h, z, w, Math.round(w / 0.8), BRICK, side);
}
const stripe =
  (a, c, n, tw = 0, r = 1) =>
  (x, y, z) =>
    Math.floor((Math.atan2(z, x) / 6.2832 + (y * tw) / r) * n + 100) % 2 ? a : c;
const band = (a, c, h) => (x, y) => (Math.floor((y + 50) / h) % 2 ? a : c);
export function basil(b, x = 0, z = 0, s = 1) {
  const o = (dx, dz, r, base, h, dome, body = BRICK) => {
    const X = x + dx * s,
      Z = z + dz * s;
    b.cyl(X, 1.6 * s, Z, r * 1.12 * s, base * s, body, { s: 8 });
    b.cyl(X, (1.6 + base) * s, Z, r * 1.22 * s, 0.25 * s, WHITE, { s: 8 });
    b.cyl(X, (1.85 + base) * s, Z, r * 0.74 * s, h * s, body, { s: 8 });
    for (let i = 0; i < 8; i++) {
      const a = i * 0.7854 + 0.39;
      b.box(
        X + Math.cos(a) * r * 1.05 * s,
        (1.9 + base * 0.35) * s,
        Z + Math.sin(a) * r * 1.05 * s,
        0.22 * s,
        base * 0.4 * s,
        0.22 * s,
        WHITE,
      );
    }
    b.cyl(X, (1.85 + base + h) * s, Z, r * 0.84 * s, 0.18 * s, WHITE, { s: 8 });
    b.onion(X, (2 + base + h) * s, Z, r * s, dome);
  };
  b.box(x, 0, z, 10.4 * s, 1.6 * s, 10 * s, '#c9654b');
  b.box(x, 1.5 * s, z, 10.8 * s, 0.2 * s, 10.4 * s, SNOW);
  for (let i = 0; i < 6; i++) b.arch(x - 4.2 * s + i * 1.68 * s, 0.75 * s, z + 5.05 * s, 0.5 * s, 0.14 * s, 0.15, WHITE);
  // central tent
  b.cyl(x, 1.6 * s, z, 1.9 * s, 5 * s, BRICK, { s: 8 });
  b.cyl(x, 6.6 * s, z, 2.1 * s, 0.3 * s, WHITE, { s: 8 });
  b.cyl(x, 6.9 * s, z, 1.75 * s, 4.6 * s, band('#c65a45', '#e8d6b0', 0.55 * s), { rt: 0.42 * s, s: 8 });
  b.cyl(x, 11.5 * s, z, 0.42 * s, 0.7 * s, WHITE, { s: 8 });
  b.onion(x, 12.1 * s, z, 0.62 * s, GOLD);
  o(3.6, 0, 1.45, 2.6, 1.6, stripe('#2f8a5b', '#f0c84a', 14, 0.22, 1.45 * s));
  o(-3.6, 0, 1.45, 2.6, 1.6, stripe('#2a62b8', '#f2f2f2', 14, 0.22, 1.45 * s));
  o(0, 3.6, 1.5, 2.9, 1.7, stripe('#c5303a', '#f3eee0', 12, 0.3, 1.5 * s));
  o(0, -3.6, 1.5, 2.9, 1.7, stripe('#c5303a', '#2f8a5b', 12, 0));
  o(2.9, 2.9, 1.05, 1.5, 1.2, stripe('#e8a62c', '#2f8a5b', 10, -0.4, 1.05 * s));
  o(-2.9, 2.9, 1.05, 1.5, 1.2, stripe('#3aa1a8', '#f3eee0', 10, 0.4, 1.05 * s));
  o(-2.9, -2.9, 1.05, 1.5, 1.2, stripe('#c5303a', '#f0c84a', 10));
  o(2.9, -2.9, 1.05, 1.5, 1.2, stripe('#2a62b8', '#e8a62c', 10));
  b.box(x + 6.6 * s, 0, z + 1.5 * s, 2.2 * s, 3.4 * s, 2.2 * s, BRICK);
  b.pyr(x + 6.6 * s, 3.4 * s, z + 1.5 * s, 2.3 * s, 2.6 * s, GREEN);
  b.onion(x + 6.6 * s, 5.6 * s, z + 1.5 * s, 0.35 * s, GOLD);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283;
    b.glow(x + Math.cos(a) * 6.3 * s, 0.6, z + Math.sin(a) * 6 * s, '#ffb45e', 2.2 * s);
  }
}
function church(b, x, z, w, h, col, dome, n = 5, r = 1) {
  // cube church
  b.box(x, 0, z, w, h, w, col);
  for (let i = -1; i <= 1; i++) {
    b.arch(x + (i * w) / 3, h, z + w / 2 - 0.15, w / 6 - 0.14, 0.14, 0.3, col);
    b.arch(x + (i * w) / 3, h, z - w / 2 + 0.15, w / 6 - 0.14, 0.14, 0.3, col);
    b.box(x + (i * w) / 3, h * 0.35, z + w / 2, w * 0.05, h * 0.4, 0.08, '#ffd98a', { em: 1 });
  }
  b.pyr(x, h, z, w * 1.02, w * 0.16, SNOW);
  const d = (dx, dz, R, H) => {
    b.cyl(x + dx, h, z + dz, R * 0.72, H, col);
    b.onion(x + dx, h + H, z + dz, R, dome);
  };
  d(0, 0, w * 0.2 * r, w * 0.42);
  if (n === 5)
    for (const q of [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ])
      d(q[0] * w * 0.3, q[1] * w * 0.3, w * 0.125 * r, w * 0.26);
}
function plane(b, s = 1) {
  b.add(new T.CapsuleGeometry(0.62 * s, 6 * s, 6, 14), WHITE, 0, 0, 0, { rz: Math.PI / 2 });
  b.box(0, -0.2 * s, 0, 5.6 * s, 0.16 * s, 1.27 * s, RED);
  for (const q of [1, -1]) {
    b.add(
      new T.BoxGeometry(1.5 * s, 0.1 * s, 4.4 * s).applyMatrix4(new T.Matrix4().makeShear(0, 0, 0, 0, -q * 0.45, 0)),
      '#dfe4ee',
      -0.2 * s,
      -0.2 * s,
      q * 2.5 * s,
    );
    b.box(-3.2 * s, 0.2 * s, q * 0.9 * s, 0.8 * s, 0.08 * s, 1.5 * s, '#dfe4ee');
    b.add(new T.CylinderGeometry(0.25 * s, 0.25 * s, 1 * s, 12), '#8b93a8', 0.1 * s, -0.6 * s, q * 1.7 * s, { rz: Math.PI / 2 });
    b.glow(-0.4 * s, -0.2 * s, q * 4.7 * s, q > 0 ? '#ff5555' : '#66ff99', 1.6);
  }
  b.add(
    new T.BoxGeometry(1.1 * s, 1.7 * s, 0.12 * s).applyMatrix4(new T.Matrix4().makeShear(0, 0, -0.5, 0, 0, 0)),
    RED,
    -3.3 * s,
    1.1 * s,
    0,
  );
  for (let i = 0; i < 9; i++)
    for (const q of [1, -1]) b.box((-2.2 + i * 0.55) * s, 0.1 * s, q * 0.6 * s, 0.2 * s, 0.22 * s, 0.08 * s, '#ffe9a8', { em: 1 });
}
const people = (b, n, w, d, z = 0, seed = 7) => {
  const r = rng(seed);
  for (let i = 0; i < n; i++)
    b.person((r() - 0.5) * w, z + (r() - 0.5) * d, ['#c5303a', '#2a62b8', '#e8a62c', '#2f8a5b', '#6b4a8a', '#33394f'][i % 6], 0.55);
};
const bowl = (b, x, z, s, soup) => {
  b.cyl(x, 0.05, z, 2.4 * s, 0.15, WHITE);
  b.add(
    new T.LatheGeometry(
      [
        [0.9, 0],
        [1.6, 0.5],
        [2, 1.3],
        [1.85, 1.3],
        [1.5, 0.6],
        [0, 0.4],
      ].map((q) => new T.Vector2(q[0] * s, q[1] * s)),
      28,
    ),
    (px, py) => (py > 1 * s ? '#2a62b8' : '#f3f1ec'),
    x,
    0.2,
    z,
  );
  b.cyl(x, 0.2 + 1.02 * s, z, 1.75 * s, 0.08, soup, { s: 28 });
};
const steam = (g) => (t, G) => {
  G.children[g].children.forEach((m, i) => {
    const f = (t * 0.45 + i / 6) % 1;
    m.position.set(Math.sin(f * 5 + i) * 0.45, 2.6 + f * 4, Math.cos(i * 2) * 0.5);
    m.scale.setScalar(0.35 + f * 0.8);
    m.material.opacity = 0.42 * Math.sin(f * Math.PI);
  });
};
const addSteam = (g) => {
  const s = new T.Group();
  for (let i = 0; i < 6; i++)
    s.add(
      new T.Mesh(
        new T.SphereGeometry(1, 10, 8),
        new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.3, depthWrite: false }),
      ),
    );
  g.add(s);
  return g.children.length - 1;
};

// each returns {b, extra?(group,M) -> anim(t,group)}, h = look-at height, d = camera distance
export const MARKS = {
  airport() {
    const b = new B();
    b.box(0, 0, -5, 22, 2.6, 5, '#cfd8e6');
    b.vault(0, 2.5, -5, 22, 2.6, '#eef3fb');
    b.wins(0, 0.3, -2.45, 21, 2, 18, 1, { hh: 1.5, ww: 0.9, c: '#ffe2a0' });
    b.cyl(-9, 0, -9, 0.8, 8, WHITE);
    b.cyl(-9, 8, -9, 1.2, 1.4, '#39506b', { rt: 1.7, s: 12 });
    b.cyl(-9, 9.4, -9, 1.7, 0.3, RED);
    b.glow(-9, 10.2, -9, '#ff5555', 2.6);
    b.box(0, 0.02, 5, 60, 0.06, 4.4, '#59607a');
    for (let i = -9; i < 10; i++) {
      b.box(i * 3, 0.1, 5, 1.3, 0.03, 0.2, WHITE);
      b.glow(i * 3, 0.3, 7.3, '#ffe39a', 0.9);
      b.glow(i * 3, 0.3, 2.7, '#ffe39a', 0.9);
    }
    for (let i = 0; i < 8; i++) b.tree(-13 + i * 3.7, -11 - (i % 3), 1.2);
    return { b, h: 3, d: 62, az: 0.35 };
  },
  hotel() {
    const b = new B();
    b.box(0, 0, 0, 10, 13, 5, '#d8c3a5');
    b.box(0, 13, 0, 10.4, 0.5, 5.4, SNOW);
    b.box(-5.6, 0, 1, 4, 8, 6, '#b9925f');
    b.box(-5.6, 8, 1, 4.2, 0.35, 6.2, SNOW);
    b.wins(1, 3, 2.55, 8.6, 9.6, 8, 8);
    b.wins(-5.6, 2.6, 4.05, 3.4, 5, 3, 4);
    b.box(0, 0, 3.6, 12, 2.3, 2.4, '#6a3f35');
    b.box(0, 2.3, 3.6, 12.3, 0.25, 2.7, GOLD);
    b.wins(0, 0.3, 4.85, 11, 1.7, 8, 1, { hh: 1.3, ww: 1 });
    b.box(1, 12, 2.8, 4.6, 1.2, 0.2, '#7a1626');
    b.box(1, 12.15, 2.95, 4, 0.85, 0.08, '#ffe6a8', { em: 1 });
    b.tree(6.8, 5.5, 1.5, 26);
    b.tree(-8.4, 6, 1.1, 14);
    b.lamp(3, 7);
    b.lamp(-3, 7);
    b.box(0, 0, 8, 2, 0.7, 1, '#f1c232');
    b.box(-0.1, 0.7, 8, 1.1, 0.5, 0.9, '#2c3040');
    people(b, 3, 5, 1.5, 6.4);
    return { b, h: 6, d: 62, az: -0.4 };
  },
  gum() {
    const b = new B();
    b.box(0, 0, 0, 24, 5, 7, CREAM);
    b.box(0, 5, 0, 24.3, 0.3, 7.3, SNOW);
    for (const z of [-1.9, 1.9]) {
      b.vault(0, 5.2, z, 23, 1.35, '#9fd4e8');
      for (let i = 0; i < 14; i++) b.arch(-11 + i * 1.7, 5.2, z, 1.35, 0.08, 0.1, '#5e7f8c', { ry: Math.PI / 2 });
    }
    for (const x of [-3, 3]) {
      b.box(x, 0, 3.1, 2.4, 7.4, 2, CREAM);
      b.pyr(x, 7.4, 3.1, 2.6, 3, '#6d8a86');
      b.sph(x, 10.4, 3.1, 0.18, GOLD);
    }
    b.arch(0, 2.4, 3.6, 1.3, 0.3, 0.4, WHITE);
    b.box(0, 0, 3.55, 2.6, 2.4, 0.1, '#ffcf70', { em: 1 });
    for (const q of [-7.8, 7.8]) {
      b.wins(q, 0.3, 3.55, 7.6, 1.6, 6, 1, { hh: 1.2 });
      b.wins(q, 2.1, 3.55, 7.6, 2.6, 6, 2);
    } // facade outlined in bulbs
    for (let i = 0; i <= 48; i++) {
      const x = -12 + i * 0.5;
      b.glow(x, 5.2, 3.75, '#ffd27a', 0.62);
      b.glow(x, 2, 3.75, '#ffd27a', 0.5);
    }
    for (let i = 0; i < 10; i++) for (const x of [-12, -4.3, -1.7, 1.7, 4.3, 12]) b.glow(x, 0.4 + i * 0.5, 3.8, '#ffd27a', 0.5);
    b.tree(-8, 7, 1.4, 24);
    b.tree(8, 7, 1.4, 24);
    people(b, 10, 16, 3, 8);
    return { b, h: 4, d: 64, az: 0.45 };
  },
  redsq() {
    const b = new B();
    basil(b, 4.2, -2, 0.95);
    kremTower(b, -6.5, -3.5, 0.98);
    wall(b, -14, -3.5, 12);
    wall(b, -0.3, -9.5, 0.01);
    b.tree(-2.2, 6.5, 1.5, 34);
    b.stall(-7, 6, RED, 0.25);
    b.stall(-10, 7, GREEN, 0.3);
    b.stall(6, 8.5, RED, -0.2);
    b.lamp(1.2, 8);
    people(b, 12, 14, 4, 8.5, 3);
    b.cyl(-6, 0.02, 11.5, 3.6, 0.1, '#bfe6f5', { s: 30 });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.283;
      b.glow(-6 + Math.cos(a) * 3.7, 0.5, 11.5 + Math.sin(a) * 3.7, i % 2 ? '#7fe3ff' : '#ffd45e', 0.7);
    }
    return { b, h: 5, d: 70, az: 0.25 };
  },
  basil() {
    const b = new B();
    basil(b, 0, 0, 1.25);
    b.tree(-9, 5, 1.2, 18);
    b.lamp(8, 8);
    b.lamp(-5, 9);
    people(b, 9, 10, 3, 9);
    return { b, h: 7, d: 58, az: -0.5 };
  },
  zaryadye() {
    const b = new B();
    b.box(0, 0.02, 7, 32, 0.1, 9, '#8fc4de');
    const pts = [
      [-7, -2],
      [-4, 5],
      [0, 9.5],
      [4, 5],
      [7, -2],
    ];
    const cv = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(p[0], 0, p[1])));
    let pr = null;
    for (let i = 0; i <= 40; i++) {
      const p = cv.getPoint(i / 40),
        h = 1.6 + Math.sin((i / 40) * Math.PI) * 1.6;
      if (pr) {
        const dx = p.x - pr.x,
          dz = p.z - pr.z,
          l = Math.hypot(dx, dz);
        b.box((p.x + pr.x) / 2, h, (p.z + pr.z) / 2, l * 1.15, 0.6, 2, '#a9785a', { ry: -Math.atan2(dz, dx) });
      }
      b.glow(p.x, h + 0.7, p.z, '#ffe2a0', 0.8);
      if (i % 3 === 0) b.person(p.x, p.z, ['#c5303a', '#2a62b8', '#e8a62c'][((i % 9) / 3) | 0], 0.01);
      pr = p;
    }
    b.sph(-8, 0, -6, 4.4, '#8cc6de', { half: 1 });
    for (let i = 0; i < 5; i++) b.add(new T.TorusGeometry(4.43, 0.07, 5, 30, Math.PI), WHITE, -8, 0, -6, { ry: (i * Math.PI) / 5 });
    b.sph(6.5, -0.6, -7, 5, SNOW, { half: 1 });
    b.arch(5, 0.1, -2.4, 2.3, 0.3, 3, '#9fd4e8');
    const r = rng(5);
    for (let i = 0; i < 16; i++) {
      const x = -12 + r() * 24,
        z = -9 + r() * 5;
      i % 2 ? b.tree(x, z, 0.8 + r() * 0.5) : b.bare(x, z, 1.2);
    }
    for (const x of [-10, -3, 3, 10]) b.lamp(x, 1);
    people(b, 6, 14, 2, 0.5);
    return { b, h: 2.6, d: 60, az: 0.5 };
  },
  nikolskaya() {
    const b = new B();
    const cs = ['#e9c7a0', '#d98f7a', '#f0dfb8', '#a9c4c9', '#e2b36a'];
    for (let i = 0; i < 5; i++)
      for (const s of [1, -1]) {
        const z = -8 + i * 4;
        b.box(s * 5, 0, z, 4, 4.2 + ((i * 7 + (s > 0 ? 3 : 0)) % 4), 3.9, cs[(i + (s > 0 ? 2 : 0)) % 5]);
        const h = 4.2 + ((i * 7 + (s > 0 ? 3 : 0)) % 4);
        b.box(s * 5, h, z, 4.2, 0.3, 4, SNOW);
        b.wins(s * 2.97, 0.4, z, 3.4, 3.8, 3, 3, { side: 1 });
        b.wins(s * 5, h - 3, z + 2, 3, 2.4, 3, 2);
      }
    for (let j = 0; j < 13; j++) {
      const z = -9.5 + j * 1.55;
      b.garland([-3, 4.6, z], [3, 4.6, z], 11, 0.7, ['#ffe7ad', '#ffd45e']);
      b.garland([-3, 4.6, z], [3, 4.6, z + 1.55], 11, 0.5, ['#cfeaff', '#ffe7ad']);
    }
    people(b, 14, 3.6, 18, 0, 11);
    b.tree(0, 10.5, 1, 18);
    return { b, h: 3, d: 54, az: 0.16, el: 0.5 };
  },
  bolshoi() {
    const b = new B();
    b.box(0, 0, -2, 12, 5.4, 11, '#efd9b4');
    b.box(0, 5.4, -2, 12.4, 0.35, 11.4, WHITE);
    b.box(0, 5.7, -4, 8.5, 2.6, 7, '#efd9b4');
    b.roof(0, 8.3, -4, 7, 1.6, 8.8, SNOW, { ry: Math.PI / 2 });
    b.box(0, 0, 5, 9.4, 0.5, 3.2, '#cdbb9d');
    for (let i = 0; i < 8; i++) b.cyl(-4 + i * 1.143, 0.5, 6, 0.33, 4.3, WHITE, { s: 12 });
    b.box(0, 4.8, 5, 9.4, 0.7, 3.2, WHITE);
    b.roof(0, 5.5, 5, 3.3, 1.5, 9.4, '#f7efe0', { ry: Math.PI / 2 });
    b.wins(0, 0.7, 3.6, 8.6, 3.6, 7, 1, { hh: 3, ww: 0.6 });
    for (let i = 0; i < 4; i++) {
      const x = -0.75 + i * 0.5;
      b.box(x, 7.2, 6, 0.2, 0.45, 0.8, '#4f6b5e');
      b.box(x, 7.5, 6.45, 0.16, 0.5, 0.2, '#4f6b5e');
    }
    b.box(0, 7, 5, 0.9, 0.6, 0.6, '#4f6b5e');
    b.cyl(0, 7.5, 5, 0.14, 0.9, '#4f6b5e', { s: 6 });
    b.wins(-5.2, 0.8, 3.55, 1.4, 4, 1, 3);
    b.wins(5.2, 0.8, 3.55, 1.4, 4, 1, 3);
    for (let i = 0; i < 9; i++) b.glow(-4.6 + i * 1.15, 0.7, 7.2, '#ffc26e', 2);
    b.tree(-8.5, 8, 1.3, 24);
    b.tree(8.5, 8, 1.3, 24);
    b.cyl(0, 0, 11, 1.8, 0.5, '#c8ccd8');
    people(b, 8, 10, 2, 9.4);
    return { b, h: 4, d: 56, az: -0.35 };
  },
  tverskaya() {
    const b = new B();
    b.box(0, 0, -6, 14, 7, 4, '#b5453c');
    b.box(0, 7, -6, 14.3, 0.3, 4.3, SNOW);
    for (let i = 0; i < 8; i++) b.cyl(-3.5 + i, 2, -3.8, 0.16, 4.4, WHITE, { s: 8 });
    b.wins(0, 0.4, -3.95, 13, 6, 11, 4);
    b.box(0, 6.4, -3.9, 8.4, 0.7, 0.5, WHITE);
    b.tree(0, 2, 2.3, 60);
    [
      [-7, 3, 0.5],
      [-4.6, 6.4, 0.25],
      [4.6, 6.4, -0.25],
      [7, 3, -0.5],
    ].forEach((q, i) => b.stall(q[0], q[1], i % 2 ? GREEN : RED, q[2]));
    b.garland([-8, 4, 0], [0, 7.6, 2], 14, 1, ['#ffd45e', '#ff7b7b']);
    b.garland([8, 4, 0], [0, 7.6, 2], 14, 1, ['#ffd45e', '#7fe3ff']);
    people(b, 12, 12, 4, 7.5, 9);
    return { b, h: 3.6, d: 54, az: 0.3 };
  },
  patriki() {
    const b = new B();
    b.box(0, 0.02, 3, 14, 0.14, 7.5, '#b9e2f3');
    b.box(0, 0, 3, 14.8, 0.1, 8.3, '#d8ccb8');
    b.box(0, 0, -4.2, 6, 3, 3, '#f0d79c');
    b.roof(0, 3, -4.2, 6.4, 1.5, 3.5, SNOW);
    b.roof(0, 3, -2.8, 1, 1.4, 2.4, WHITE, { ry: Math.PI / 2 });
    for (let i = 0; i < 4; i++) b.cyl(-0.9 + i * 0.6, 0, -2.3, 0.13, 2.9, WHITE, { s: 8 });
    b.wins(0, 0.4, -2.65, 5.6, 2.2, 7, 1);
    b.house(-9.4, -6, 5, 6, 4, '#d98f7a');
    b.house(9.4, -6, 5, 7, 4, '#a9c4c9');
    b.house(-12, 2, 4, 5, 4, '#e2b36a');
    b.house(12, 2, 4, 5.4, 4, '#c9a0a8');
    for (let i = 0; i < 7; i++) {
      b.bare(-7.5 + i * 2.5, 8.2, 1.5);
      i % 2 && b.lamp(-7.5 + i * 2.5 + 1, 8.4);
    }
    for (const x of [-8, 8]) for (const z of [0, 4]) b.bare(x, z, 1.5);
    b.garland([-7, 2.4, -0.6], [7, 2.4, -0.6], 26, 0.5);
    people(b, 7, 11, 5, 3, 4);
    return { b, h: 2.4, d: 56, az: -0.3 };
  },
  saviour() {
    const b = new B();
    b.box(0, 0, 0, 14, 1, 14, '#d9d4cc');
    church(b, 0, 0, 10, 7, WHITE, GOLD, 5, 1.32);
    b.box(0, 1, 5.1, 3, 4, 0.3, WHITE);
    b.arch(0, 3, 5.3, 0.9, 0.2, 0.2, GOLD);
    b.box(0, 1, 5.25, 1.7, 2, 0.1, '#7a4a28');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      b.glow(Math.cos(a) * 7.6, 0.8, Math.sin(a) * 7.6, '#ffc987', 2.4);
    }
    for (const q of [
      [-8, 9],
      [8, 9],
    ])
      b.lamp(...q, 2.2);
    people(b, 6, 8, 2, 9);
    return { b, h: 7, d: 62, az: 0.4 };
  },
  melnikov() {
    const b = new B();
    b.cyl(0, 0, 1.4, 2.8, 5, WHITE, { s: 30 });
    b.cyl(0, 0, -2.4, 2.8, 7, WHITE, { s: 30 });
    b.cyl(0, 5, 1.4, 2.85, 0.2, SNOW, { s: 30 });
    b.cyl(0, 7, -2.4, 2.85, 0.2, SNOW, { s: 30 });
    b.box(0, 0.4, 4.05, 1.9, 4, 0.4, '#9fc4d8');
    b.box(0, 0.5, 4.3, 1.6, 3.7, 0.05, '#ffe2a0', { em: 1 });
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 18; i++) {
        const a = ((i + (j % 2) / 2) / 18) * 6.283;
        for (const [z, h0] of [
          [1.4, 0.9],
          [-2.4, 2.6],
        ]) {
          if (z > 0 && Math.sin(a) > 0.8) continue;
          const y = h0 + j * 0.85;
          b.add(new T.CylinderGeometry(0.27, 0.27, 0.12, 6).scale(1, 1, 1.45), '#ffd98a', Math.cos(a) * 2.79, y, z + Math.sin(a) * 2.79, {
            rx: Math.PI / 2,
            ry: Math.PI / 2 - a,
            em: 1,
          });
        }
      }
    b.house(-8.6, -4, 5, 5, 4.4, '#e2b36a');
    b.house(8.6, -4, 5, 6.4, 4.4, '#d98f7a');
    b.tree(-5, 4, 1.1);
    b.bare(5, 3, 1.6);
    b.bare(-7, 5, 1.4);
    b.lamp(3.6, 6);
    b.lamp(-3.6, 6);
    people(b, 4, 6, 1.4, 7.4);
    return { b, h: 3.4, d: 44, az: 0.45 };
  },
  dream() {
    const b = new B();
    b.sph(0, 0, -6, 9, '#a9d8ea', { half: 1 });
    for (let i = 0; i < 6; i++) b.add(new T.TorusGeometry(9.03, 0.08, 5, 40, Math.PI), WHITE, 0, 0, -6, { ry: (i * Math.PI) / 6 });
    const tw = (x, z, r, h, c, d) => {
      b.cyl(x, 0, z, r, h, c);
      b.cyl(x, h, z, r * 1.2, 0.3, WHITE);
      b.cone(x, h + 0.3, z, r * 1.25, r * 3, d);
      b.box(x, h + 0.3 + r * 3, z, 0.06, 0.7, 0.06, GOLD);
      b.wins(x, h * 0.35, z + r, r, h * 0.5, 1, 2);
    };
    b.box(0, 0, 3, 12, 3.8, 3, '#f4e3ee');
    crenel(b, 0, 3.8, 4.3, 12, 14, '#f4e3ee');
    tw(-6, 3, 1.2, 6, '#f4e3ee', '#2a62b8');
    tw(6, 3, 1.2, 6, '#f4e3ee', '#2a62b8');
    tw(-2.4, 3.4, 1, 7.6, '#f6d0dc', '#7a3f9a');
    tw(2.4, 3.4, 1, 7.6, '#f6d0dc', '#7a3f9a');
    tw(0, 1.6, 1.3, 9.6, '#fff', '#c5303a');
    b.arch(0, 1.4, 4.6, 1.1, 0.3, 0.3, GOLD);
    b.box(0, 0, 4.55, 2.2, 1.6, 0.1, '#ffcf70', { em: 1 });
    b.garland([-6, 6, 4.4], [0, 8, 4], 16, 1.4, ['#ff7bd0', '#ffd45e', '#7fe3ff']);
    b.garland([6, 6, 4.4], [0, 8, 4], 16, 1.4, ['#ff7bd0', '#ffd45e', '#7fe3ff']);
    b.tree(-9, 7, 1.2, 18);
    b.tree(9, 7, 1.2, 18);
    people(b, 12, 12, 3, 8, 13);
    return { b, h: 5, d: 60, az: -0.3 };
  },
  market() {
    const b = new B();
    b.tree(0, 0, 3.4, 110);
    for (let i = 0; i < 9; i++) {
      const a = -0.6 + i * 0.55;
      if (i === 4) continue;
      b.stall(Math.sin(a - 1.6) * 8.4, Math.cos(a - 1.6) * 8.4, [RED, GREEN, '#e8a62c'][i % 3], a - 1.6);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283;
      b.garland([0, 9, 0], [Math.cos(a) * 8.5, 2.4, Math.sin(a) * 8.5], 16, 0.8, ['#ffd45e', '#ff7b7b', '#7fe3ff']);
    }
    b.box(0, 0, -13, 20, 6, 3, '#c9654b');
    b.box(0, 6, -13, 20.3, 0.3, 3.3, SNOW);
    b.wins(0, 0.5, -11.45, 19, 5, 14, 3);
    for (const x of [-3, 3]) {
      b.box(x, 6, -13, 2, 2, 2, '#c9654b');
      b.pyr(x, 8, -13, 2.2, 2.6, GREEN);
    }
    people(b, 18, 13, 7, 5, 17);
    return { b, h: 5, d: 60, az: 0.2 };
  },
  kamerger() {
    const b = new B();
    const cs = ['#a9c4c9', '#f0dfb8', '#d98f7a'];
    for (let i = 0; i < 3; i++)
      for (const s of [1, -1]) {
        const z = -6 + i * 5;
        const h = 5 + ((i + (s > 0 ? 1 : 0)) % 3);
        b.box(s * 6, 0, z, 4.4, h, 4.9, cs[(i + (s > 0 ? 1 : 0)) % 3]);
        b.box(s * 6, h, z, 4.6, 0.3, 5, SNOW);
        b.wins(s * 3.77, 0.3, z, 4.4, 1.6, 3, 1, { side: 1, hh: 1.2, ww: 1 });
        b.wins(s * 3.77, 2.3, z, 4.4, h - 2.8, 3, 2, { side: 1 });
        b.wins(s * 6, 0.5, z + 2.5, 3.6, h - 1, 3, 3);
      }
    for (let i = 0; i < 4; i++)
      for (const s of [1, -1]) {
        const z = -7 + i * 4.4 + (s > 0 ? 1.5 : 0);
        b.cyl(s * 2.3, 0, z, 0.05, 1.7, '#4b3a34', { s: 5 });
        b.cone(s * 2.3, 1.5, z, 1.05, 0.6, i % 2 ? RED : '#e8a62c', { s: 8 });
        b.cyl(s * 2.3, 0, z, 0.4, 0.6, WOOD, { s: 10 });
        b.glow(s * 2.3, 1.4, z, '#ffc26e', 1.4);
      }
    for (let j = 0; j < 7; j++) b.garland([-3.7, 5, -8 + j * 2.6], [3.7, 5, -8 + j * 2.6], 12, 0.9, ['#ffd45e', '#fff2c8']); // hot drink
    b.cyl(0, 0.02, 9.4, 1.6, 0.15, WHITE);
    b.cyl(0, 0.15, 9.4, 0.8, 1.7, RED, { rt: 1 });
    b.cyl(0, 1.8, 9.4, 0.9, 0.08, '#6b3d22');
    b.tor(1.15, 1.05, 9.4, 0.42, 0.1, RED);
    people(b, 10, 3, 12, 0, 23);
    return { b, h: 3, d: 54, az: 0.14, el: 0.48 };
  },
  vdnkh_arch() {
    const b = new B();
    const c = '#f3e2b5';
    for (const x of [-6, -2, 2, 6]) {
      b.box(x, 0, 0, 1.5, 7, 2.6, c);
      b.box(x, 2, 1.35, 0.9, 3.4, 0.1, GOLD);
    }
    b.box(0, 7, 0, 14.4, 2.3, 3, c);
    b.box(0, 9.3, 0, 14.8, 0.35, 3.3, SNOW);
    for (const x of [-4, 0, 4]) b.arch(x, 5.4, 0, 1.25, 0.5, 2.5, c);
    b.box(0, 9.6, 0, 3.4, 1, 1.6, c); // tractor driver & farm woman
    for (const x of [-0.45, 0.45]) {
      b.cyl(x, 10.6, 0, 0.32, 1.6, GOLD, { rt: 0.2, s: 8 });
      b.sph(x, 12.4, 0, 0.24, GOLD);
    }
    b.sph(0, 13.5, 0, 0.65, GOLD);
    b.box(0, 12.4, 0, 0.1, 0.9, 0.1, GOLD);
    b.wins(0, 7.6, 1.55, 13, 1, 13, 1, { ww: 0.3, hh: 0.7, c: '#ffcf70' });
    for (let i = 0; i <= 28; i++) b.glow(-7 + i * 0.5, 9.3, 1.7, '#ffd27a', 0.8);
    for (const x of [-7, -5, -3, -1, 1, 3, 5, 7]) for (let i = 0; i < 9; i++) b.glow(x, 0.5 + i * 0.75, 1.5, '#ffd27a', 0.7);
    for (const s of [1, -1]) for (let i = 0; i < 4; i++) b.tree(s * (4.6 + (i % 2)), 4 + i * 2.6, 1, 16);
    people(b, 12, 6, 7, 7, 29);
    return { b, h: 5.6, d: 58, az: -0.25 };
  },
  ferris() {
    const b = new B();
    for (const z of [-1.3, 1.3])
      for (const s of [1, -1]) b.add(new T.CylinderGeometry(0.22, 0.35, 12.6, 8), WHITE, s * 2.6, 5.8, z, { rz: s * 0.44 });
    b.box(0, 0, 3, 14, 1.4, 3, '#dfe4ee');
    b.wins(0, 0.2, 4.55, 13, 1, 10, 1, { hh: 0.8, ww: 0.9 });
    b.box(0, 1.4, 3, 14.2, 0.2, 3.2, SNOW);
    b.stall(-9, 8, RED, 0.3);
    b.stall(9, 8, GREEN, -0.3);
    b.box(-6, 0, 8.5, 3.4, 0.5, 2, '#2c3040');
    for (const x of [-7.4, -4.6]) b.box(x, 0.5, 8.5, 0.6, 1.5, 0.7, '#16182a');
    people(b, 26, 15, 4, 10.5, 31);
    b.tree(6, 7, 1.2, 20);
    return {
      b,
      h: 10,
      d: 74,
      az: 0.35,
      extra(g, M) {
        const w = new B();
        w.tor(0, 0, 0, 10, 0.2, WHITE);
        w.tor(0, 0, 0, 8.6, 0.1, WHITE);
        w.cyl(0, -0.8, 0, 0.9, 1.6, RED, { rx: 0 });
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * 6.283;
          w.add(new T.BoxGeometry(0.07, 10, 0.07), '#cfd8ee', -Math.sin(a) * 5, Math.cos(a) * 5, 0, { rz: a });
        }
        for (let i = 0; i < 120; i++) {
          const a = (i / 120) * 6.283,
            k = Math.floor(i / 40);
          for (const r of [10, 9, 8, 6.5])
            w.glow(Math.cos(a) * r, Math.sin(a) * r, 0.25, ['#ffffff', '#4f8dff', '#ff4a55'][k], r === 10 ? 1.25 : 0.8);
        }
        const W = w.build(M);
        W.position.y = 11.4;
        g.add(W);
        const cab = new T.Group();
        for (let i = 0; i < 24; i++) {
          const c = new B();
          c.sph(0, 0, 0, 0.55, '#e8eefc');
          c.box(0, -0.25, 0, 0.8, 0.35, 0.8, '#ffe2a0', { em: 1 });
          cab.add(c.build(M));
        }
        g.add(cab);
        return (t) => {
          const r = t * 0.16;
          W.rotation.z = r;
          cab.children.forEach((c, i) => {
            const a = (i / 24) * 6.283 + r;
            c.position.set(Math.cos(a) * 10.6, 11.4 + Math.sin(a) * 10.6, 0);
          });
        };
      },
    };
  },
  troitskaya() {
    const b = new B();
    kremTower(b, 0, -4, 1.12);
    wall(b, -9, -4, 14, 2.8);
    wall(b, 9, -4, 14, 2.8);
    b.box(0, 0, 2.5, 2.4, 1.6, 10, BRICK);
    crenel(b, -1.1, 1.6, 2.5, 10, 12, BRICK, 1);
    crenel(b, 1.1, 1.6, 2.5, 10, 12, BRICK, 1);
    b.cyl(0, 0, 8.6, 2.2, 3, WHITE, { s: 20 });
    crenel(b, 0, 3, 8.6, 3.6, 5, WHITE);
    for (let i = 0; i < 6; i++) {
      b.tree(-13 + i * 1.9, 2 + (i % 2) * 2.4, 1.1);
      b.tree(4 + i * 1.9, 2 + (i % 2) * 2.4, 1.1);
    }
    b.box(6, 0, 9, 3, 1.8, 1.6, '#9fc4d8');
    b.box(6, 1.8, 9, 3.3, 0.25, 1.9, SNOW);
    b.wins(6, 0.3, 9.85, 2.8, 1.2, 3, 1, { hh: 0.9 });
    people(b, 7, 4, 2, 11.5, 37);
    return { b, h: 6.4, d: 62, az: -0.35 };
  },
  cathedrals() {
    const b = new B();
    b.box(0, 0, 2, 26, 0.12, 18, '#d6d9e2');
    church(b, -7, -2, 6.4, 5.4, WHITE, GOLD, 5, 1.25);
    church(b, 7.4, -3, 5.4, 4.6, '#f7ead0', GOLD, 5, 1.2); // Ivan the Great
    b.cyl(0.4, 0, -5, 1.7, 6, WHITE, { s: 8 });
    b.cyl(0.4, 6, -5, 1.4, 4, WHITE, { s: 8 });
    b.cyl(0.4, 10, -5, 1.1, 2.6, WHITE, { s: 8 });
    for (const y of [6, 10]) b.cyl(0.4, y, -5, 1.8 - (y - 6) * 0.08, 0.25, '#d8cfc0', { s: 8 });
    b.onion(0.4, 12.5, -5, 1.3, GOLD);
    b.box(-2.3, 0, -5, 3, 6.4, 2.6, WHITE);
    b.onion(-2.3, 6.4, -5, 0.9, GOLD);
    b.cyl(5, 0.1, 6.6, 2, 0.5, '#9aa0b2');
    b.add(
      new T.LatheGeometry(
        [
          [1.7, 0],
          [1.6, 0.4],
          [1.2, 1.5],
          [1, 2.3],
          [0.55, 2.8],
          [0, 2.9],
        ].map((q) => new T.Vector2(...q)),
        24,
      ),
      '#77643a',
      5,
      0.6,
      6.6,
    );
    b.onion(5, 3.4, 6.6, 0.22, GOLD); // Tsar bell
    b.add(new T.CylinderGeometry(0.75, 0.6, 4, 16), '#4c5a50', -5, 1.7, 7, { rz: -1.45 });
    b.add(new T.CylinderGeometry(0.55, 0.55, 0.1, 16), '#15181c', -3, 1.95, 7, { rz: -1.45 });
    for (const x of [-6, -4.2]) for (const z of [6.1, 7.9]) b.add(new T.TorusGeometry(0.7, 0.16, 6, 18), '#39423c', x, 0.8, z);
    for (let i = 0; i < 4; i++) b.sph(-2 + (i % 3) * 0.75 - (i === 3 ? -0.38 : 0), i === 3 ? 1.05 : 0.5, 8.4, 0.4, '#39423c');
    people(b, 9, 10, 3, 3.4, 41);
    return { b, h: 5, d: 62, az: 0.3 };
  },
  armoury() {
    const b = new B();
    b.box(0, 0, -4, 17, 6, 5, '#f2d487');
    b.box(0, 6, -4, 17.4, 0.3, 5.4, WHITE);
    b.roof(0, 6.3, -4, 17.4, 1.7, 5.4, '#5e8a72');
    for (let i = 0; i < 10; i++) b.cyl(-7.6 + i * 1.69, 1.8, -1.4, 0.2, 4.2, WHITE, { s: 10 });
    b.wins(0, 1.9, -1.46, 15.4, 3.8, 9, 2);
    b.wins(0, 0.2, -1.46, 15.4, 1.3, 9, 1);
    b.box(0, 0, 4, 22, 0.3, 12, '#d6d9e2'); // jewelled egg on a stand
    b.cyl(0, 0, 5, 1.7, 0.4, GOLD);
    b.cyl(0, 0.4, 5, 0.5, 0.8, GOLD, { rt: 0.9 });
    const pr = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI;
      pr.push(new T.Vector2(Math.sin(a) * 1.75 * (1 - 0.13 * -Math.cos(a) * -1 * -1), 2.3 - Math.cos(a) * 2.35));
    }
    b.add(new T.LatheGeometry(pr, 28), '#176b8a', 0, 1.1, 5);
    for (const [y, r] of [
      [2.4, 1.62],
      [3.4, 1.8],
      [4.4, 1.5],
    ])
      b.add(new T.TorusGeometry(r, 0.1, 6, 30), GOLD, 0, y, 5, { rx: Math.PI / 2 });
    for (let i = 0; i < 10; i++) {
      const a = i * 0.628;
      b.sph(Math.cos(a) * 1.86, 3.4, 5 + Math.sin(a) * 1.86, 0.17, '#ffe9f0', { em: 1 });
      b.glow(Math.cos(a) * 1.9, 3.4, 5 + Math.sin(a) * 1.9, '#fff2c8', 0.8);
    }
    b.box(0, 5.7, 5, 0.5, 0.4, 0.5, GOLD);
    b.sph(0, 6.3, 5, 0.3, GOLD);
    b.tree(-7, 4, 1.2);
    b.tree(7, 4, 1.2);
    people(b, 5, 9, 1.5, 8.4, 43);
    return { b, h: 3.8, d: 48, az: -0.4 };
  },
  hotfood() {
    const b = new B();
    b.cyl(0, 0, 0, 5.4, 0.3, WOOD, { s: 32 });
    bowl(b, 0, 0, 1.35, '#a3202c');
    b.sph(0.5, 1.55, 0.3, 0.55, '#fdfaf2');
    b.sph(-1, 1.5, 0.6, 0.2, '#4c9a4a');
    b.sph(1.4, 1.5, -0.6, 0.2, '#4c9a4a'); // samovar
    b.cyl(-4, 0.3, -2.4, 0.7, 0.4, GOLD);
    b.cyl(-4, 0.7, -2.4, 0.9, 1.9, GOLD, { rt: 1.25 });
    b.cyl(-4, 2.6, -2.4, 1.25, 0.5, GOLD, { rt: 0.6 });
    b.cyl(-4, 3.1, -2.4, 0.4, 0.5, GOLD);
    b.sph(-4, 3.9, -2.4, 0.4, RED);
    b.tor(-5.4, 2, -2.4, 0.4, 0.09, GOLD);
    b.tor(-2.6, 2, -2.4, 0.4, 0.09, GOLD);
    for (let i = 0; i < 4; i++) b.sph(3.6 + (i % 2) * 0.9, 0.6, -1.6 + (i >> 1) * 0.9, 0.5, '#e0a04c');
    b.stall(-7.5, -6, RED, 0.2);
    b.stall(0, -7.5, GREEN);
    b.stall(7.5, -6, '#e8a62c', -0.2);
    b.tree(4, -7, 1.6, 30);
    return { b, h: 2.4, d: 40, az: 0.3, el: 0.52, steam: 1 };
  },
  marfo() {
    const b = new B();
    church(b, 0, -1, 5.4, 4.4, WHITE, '#4f5b66', 1, 1.7);
    b.box(0, 0, 3, 3, 2.6, 2.6, WHITE);
    b.roof(0, 2.6, 3, 3, 1.4, 3.3, SNOW, { ry: Math.PI / 2 });
    b.arch(0, 1.2, 4.35, 0.6, 0.16, 0.1, '#c9ced8');
    b.box(0, 0, 4.32, 1.2, 1.2, 0.08, '#ffcf70', { em: 1 });
    for (const s of [1, -1]) {
      b.cyl(s * 3.2, 0, -1, 1.1, 3, WHITE);
      b.sph(s * 3.2, 3, -1, 1.12, SNOW, { half: 1 });
    }
    b.box(-6, 0, 7, 9, 1.4, 0.4, WHITE);
    b.box(6, 0, 7, 9, 1.4, 0.4, WHITE);
    b.box(-1.5, 0, 7, 0.8, 2.4, 0.8, WHITE);
    b.box(1.5, 0, 7, 0.8, 2.4, 0.8, WHITE);
    b.arch(0, 2.2, 7, 1.2, 0.35, 0.5, WHITE);
    b.house(-9, -4, 5, 4, 4, '#f0dfb8');
    b.house(9, -4, 5, 4, 4, '#a9c4c9');
    for (const q of [
      [-5, 3],
      [5, 3],
      [-4.5, -6],
      [5, -6],
    ])
      b.bare(...q, 1.7);
    b.tree(-7, 3, 1.1);
    b.tree(7.4, 3.4, 1.1);
    b.lamp(-2.8, 8.5);
    b.lamp(2.8, 8.5);
    people(b, 3, 3, 1, 9.6);
    return { b, h: 3.8, d: 50, az: 0.35 };
  },
  ges2() {
    const b = new B();
    b.box(0, 0, 0, 18, 4.6, 7, '#eceff4');
    b.vault(0, 4.6, 0, 18, 1, '#9fd4e8', {});
    b.roof(0, 4.6, 0, 18.2, 1.9, 7.3, '#bfe0ee');
    b.wins(0, 0.4, 3.55, 17, 3.8, 14, 1, { hh: 3.3, ww: 0.85, c: '#ffe6b0' });
    b.box(-7, 0, 4.4, 3, 6.6, 2, '#eceff4');
    b.pyr(-7, 6.6, 4.4, 3.1, 1.6, '#7c93a0');
    for (let i = 0; i < 4; i++) {
      const x = -4.5 + i * 3;
      b.cyl(x, 4, -2, 0.5, 9.5, '#2f6fd0', { s: 14 });
      b.cyl(x, 13.5, -2, 0.62, 0.4, '#1f4fa0', { s: 14 });
      b.glow(x, 14.2, -2, '#7fb6ff', 1.8);
    }
    const r = rng(3);
    for (let i = 0; i < 12; i++) b.bare(-9 + r() * 18, 7 + r() * 4, 1.5);
    people(b, 7, 12, 2, 6, 47);
    return { b, h: 5.4, d: 60, az: -0.35 };
  },
  redoct() {
    const b = new B();
    const w = (x, z, a, h, d) => {
      b.box(x, 0, z, a, h, d, '#a5362c');
      b.box(x, h, z, a + 0.3, 0.3, d + 0.3, SNOW);
      for (let i = 0; i <= a / 1.6; i++) b.box(x - a / 2 + i * 1.6, 0, z + d / 2, 0.3, h, 0.25, '#8a2b24');
      b.wins(x, 0.5, z + d / 2 + 0.04, a * 0.96, h - 0.8, Math.round(a / 1.6), Math.round(h / 1.7));
    };
    w(-5, -2, 9.6, 6, 5);
    w(5, -3, 9.6, 8, 5);
    b.cyl(0, 0, -6, 0.8, 13, '#a5362c', { rt: 0.6 });
    b.cyl(0, 13, -6, 0.75, 0.5, WHITE);
    b.box(5, 8.3, -0.8, 6, 1.4, 0.3, '#7a1626');
    b.box(5, 8.5, -0.6, 5.4, 1, 0.06, '#ffe6a8', { em: 1 });
    // giant chocolate bar
    const g = 6;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.box(-2 + i * 1.35, 0.7 + 0, 4.4 + j * 1.35, 1.25, 0.5, 1.25, '#5a2d18');
    b.box(0, 0.25, g - 0.25, 5.7, 0.45, 4.3, '#6b3820');
    b.box(-3.9, 0.2, g - 0.25, 2.6, 0.8, 4.5, '#c5303a');
    b.box(-2.5, 0.2, g - 0.25, 0.3, 0.85, 4.5, GOLD);
    people(b, 6, 8, 1.2, 10.3, 53);
    b.lamp(-7, 7);
    b.lamp(7, 7);
    return { b, h: 4.6, d: 54, az: 0.4 };
  },
  izmailovo() {
    const b = new B();
    const t = (x, z, r, h, c, d, roof) => {
      b.cyl(x, 0, z, r, h, c, { s: 8 });
      b.cyl(x, h, z, r * 1.2, 0.3, WHITE, { s: 8 });
      b.cyl(x, h + 0.3, z, r * 1.1, r * 2.2, roof, { rt: r * 0.3, s: 8 });
      b.cyl(x, h + 0.3 + r * 2.2, z, r * 0.3, 0.5, WHITE, { s: 8 });
      b.onion(x, h + 0.7 + r * 2.2, z, r * 0.5, d);
      b.wins(x, h * 0.3, z + r * 0.95, r, h * 0.55, 1, 2);
    };
    b.box(0, 0, -3, 12, 4, 5, '#f3f1ec');
    b.roof(0, 4, -3, 12.4, 2.8, 5.6, '#3a9a8a');
    b.wins(0, 0.5, -0.45, 11, 3, 8, 2);
    t(-7, -1, 1.7, 5, '#d8584a', GOLD, '#2f8a5b');
    t(7, -1, 1.7, 5, '#e8a62c', '#2a62b8', '#c5303a');
    t(-3, -5.5, 1.5, 7, '#6fb3d8', GOLD, '#2a62b8');
    t(3, -5.5, 1.5, 8, '#f3eee0', GOLD, '#c5303a');
    b.onion(0, 6.4, -3, 1.2, stripe('#2f8a5b', '#f0c84a', 12, 0.3, 1.2));
    wall(b, 0, 1.6, 0.01);
    const m = (x, z, s, c, k) => {
      b.add(
        new T.LatheGeometry(
          [
            [0.75, 0],
            [1.05, 0.45],
            [1.1, 1.1],
            [0.85, 1.75],
            [0.62, 2],
            [0.72, 2.35],
            [0.62, 2.8],
            [0.3, 3.1],
            [0, 3.15],
          ].map((q) => new T.Vector2(q[0] * s, q[1] * s)),
          24,
        ),
        (px, py) => {
          const y = py / s;
          return y > 1.95 ? k : y > 0.95 && y < 1.15 ? '#ffd45e' : c;
        },
        x,
        0,
        z,
      );
      b.sph(x, 2.42 * s, z + 0.3 * s, 0.47 * s, '#f6d3b3');
      b.sph(x - 0.16 * s, 2.5 * s, z + 0.75 * s, 0.05 * s, '#222');
      b.sph(x + 0.16 * s, 2.5 * s, z + 0.75 * s, 0.05 * s, '#222');
      b.sph(x, 2.27 * s, z + 0.76 * s, 0.06 * s, '#c5303a');
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257;
        b.sph(x + Math.cos(a) * 0.24 * s, (0.95 + Math.sin(a) * 0.24 + 0.05) * s, z + 1.0 * s, 0.14 * s, '#fff2c8');
      }
      b.sph(x, 1 * s, z + 1.05 * s, 0.15 * s, '#ffd45e');
    };
    m(-4, 6, 1.35, '#c5303a', '#e8a62c');
    m(-0.6, 6.6, 1.05, '#2a62b8', '#c5303a');
    m(2, 7, 0.8, '#2f8a5b', '#e8a62c');
    m(4, 7.3, 0.6, '#7a3f9a', '#ff9fb0');
    b.stall(8, 5, RED, -0.4);
    b.stall(-8.6, 5, GREEN, 0.4);
    return { b, h: 4.6, d: 56, az: -0.2 };
  },
  metro() {
    const b = new B();
    const L = 16;
    b.box(0, 0, 0, L, 0.4, 12, '#d8d2c8');
    for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) if ((i + j) % 2) b.box(-7 + i * 2, 0.4, -5 + j * 2, 2, 0.02, 2, '#9c4a43'); // vaulted hall, cut open
    for (let i = 0; i < 5; i++) {
      const x = -7 + i * 3.5;
      for (const z of [-4, 1.6]) {
        b.box(x, 0.4, z, 0.9, 3.4, 0.9, '#f3eee0');
        b.box(x, 3.6, z, 1.2, 0.35, 1.2, GOLD);
      }
      b.arch(x, 3.9, -1.2, 2.8, 0.4, 0.7, '#f3eee0', { ry: Math.PI / 2 });
      b.sph(x, 5.6, -1.2, 0.4, '#ffe6a8', { em: 1 });
      b.glow(x, 5.6, -1.2, '#ffdf9a', 3);
    }
    b.box(0, 0.4, -6, L, 5.4, 0.3, '#c9b48c');
    for (let i = 0; i < 6; i++) {
      b.arch(-6.6 + i * 2.65, 2.5, -5.8, 0.8, 0.16, 0.1, GOLD);
      b.box(-6.6 + i * 2.65, 1.1, -5.82, 1.6, 1.4, 0.06, ['#c5303a', '#2a62b8', '#2f8a5b'][i % 3]);
    }
    b.box(0, 0.02, 4.6, 30, 0.1, 2.6, '#3b3f55');
    for (const z of [4, 5.3]) b.box(0, 0.12, z, 30, 0.1, 0.12, '#c9ced8');
    people(b, 8, 12, 2, -1, 59);
    b.cyl(9.8, 0, 1, 0.12, 6, '#2c2f40', { s: 8 });
    const mm = new T.Shape(
      [
        [-1, 0],
        [-0.55, 1.6],
        [0, 0.7],
        [0.55, 1.6],
        [1, 0],
        [0.62, 0],
        [0.45, 0.75],
        [0, 0.05],
        [-0.45, 0.75],
        [-0.62, 0],
      ].map((q) => new T.Vector2(...q)),
    );
    b.add(new T.ExtrudeGeometry(mm, { depth: 0.25, bevelEnabled: false }), '#ff3b3b', 9.8, 6, 1, { em: 1 });
    b.glow(9.8, 6.8, 1.2, '#ff5a4a', 5);
    return {
      b,
      h: 3,
      d: 54,
      az: 0.3,
      extra(g, M) {
        const w = new B();
        for (let i = 0; i < 3; i++) {
          const x = -5.4 + i * 5.4;
          w.box(x, 0.25, 4.65, 5.1, 2.3, 1.9, '#2a62b8');
          w.box(x, 1.2, 4.65, 5.12, 0.3, 1.92, WHITE);
          w.box(x, 2.55, 4.65, 5, 0.2, 1.7, '#dfe4ee');
          w.wins(x, 1.45, 5.62, 4.6, 1, 5, 1, { hh: 0.75, ww: 0.6 });
        }
        const W = w.build(M);
        g.add(W);
        return (t, G, u) => {
          W.position.x = -26 * Math.pow(Math.max(0, 1 - u * 1.6), 2);
        };
      },
    };
  },
  lanes() {
    const b = new B();
    const cs = ['#e2b36a', '#d98f7a', '#f0dfb8', '#a9c4c9', '#c9a0a8', '#e9c7a0'];
    const r = rng(77);
    for (let i = 0; i < 6; i++)
      for (const s of [1, -1]) {
        const x = s * (4 + Math.sin(i * 0.9) * 1.2) + Math.sin(i * 0.8) * 1.6,
          z = -9 + i * 3.5,
          y = (5 - i) * 0.55,
          h = 2.8 + r() * 2;
        b.box(x, 0, z, 3.8, y + h, 3, cs[(i * 2 + (s > 0 ? 1 : 0)) % 6]);
        b.roof(x, y + h, z, 4, 1.2, 3.3, SNOW);
        b.wins(x, y + 0.5, z + 1.52, 3.2, h - 0.6, 3, 2);
        b.wins(x - s * 1.92, y + 0.5, z, 2.4, h - 0.6, 2, 2, { side: 1 });
      }
    for (let i = 0; i < 12; i++) {
      const z = -10 + i * 1.75,
        x = Math.sin(((z + 9) / 3.5) * 0.8) * 1.6,
        y = Math.max(0, (5 - (z + 9) / 3.5) * 0.55);
      b.box(x, 0, z, 3.4, y + 0.05, 1.8, '#d5d9e6');
      i % 3 === 1 && b.lamp(x + 1.3, z, y + 1.9);
    }
    church(b, 0, -14, 4, 7, '#f0dfb8', GOLD, 1, 1.6);
    b.bare(-7.8, 5, 1.8);
    b.bare(7.6, 7, 1.8);
    people(b, 5, 2, 6, 7, 61);
    return { b, h: 3.4, d: 54, az: -0.14, el: 0.47 };
  },
  cafe() {
    const b = new B();
    b.box(0, 0, -5, 13, 6, 4, '#c98a6a');
    b.box(0, 6, -5, 13.3, 0.3, 4.3, SNOW);
    b.wins(0, 0.4, -2.95, 12, 2, 5, 1, { hh: 1.7, ww: 1.8 });
    b.wins(0, 3, -2.95, 12, 2.6, 8, 1);
    for (let i = 0; i < 10; i++) b.box(-5.6 + i * 1.24, 2.5, -2.4, 1.24, 0.15, 1.6, i % 2 ? WHITE : RED, { rx: 0.35 });
    b.cyl(0, 0, 4, 3.8, 0.25, WHITE, { s: 32 });
    b.cyl(0, 0.25, 4, 1.7, 2.7, '#2f8a7a', { rt: 2.3, s: 28 });
    b.cyl(0, 2.9, 4, 2.1, 0.08, '#6b3d22', { s: 28 });
    b.tor(2.6, 1.7, 4, 0.8, 0.2, '#2f8a7a');
    for (const q of [
      [-0.5, 4.1],
      [0.5, 4.1],
    ])
      b.sph(q[0], 2.93, q[1], 0.55, '#f3dcc0', {});
    b.cone(0, 2.85, 4.9, 0.01, 0.01, WHITE);
    b.box(-4.6, 0.25, 6, 1.6, 0.9, 1.2, '#e8b05a');
    b.box(-4.6, 1.15, 6, 1.65, 0.25, 1.25, SNOW);
    b.lamp(-6.5, 1);
    b.lamp(6.5, 1);
    b.garland([-6.5, 5.6, -2.8], [6.5, 5.6, -2.8], 22, 0.6);
    return { b, h: 2.6, d: 44, az: 0.35, steam: 1, steamAt: [0, 0, 4] };
  },
  city() {
    const b = new B();
    const g = ['#6fa6c9', '#89b9d6', '#5b86b0', '#a8cbe0'];
    const tw = (x, z, w, h, c, k = 1, tws = 0) => {
      const n = tws ? 14 : 1;
      for (let i = 0; i < n; i++)
        b.cyl(x, (i * h) / n, z, w * 0.7071 * (1 - ((1 - k) * i) / n), h / n, c, {
          rt: w * 0.7071 * (1 - ((1 - k) * (i + 1)) / n),
          s: 4,
          ry: Math.PI / 4 + i * tws,
        });
      const r = rng(Math.round(x * 31 + h * 7 + 999));
      if (!tws)
        for (let j = 0; j < h / 0.8; j++)
          for (let i = 0; i < 4; i++)
            if (r() > 0.35) {
              const kk = 1 - ((1 - k) * j * 0.8) / h;
              b.box(
                x + (i - 1.5) * w * 0.23 * kk,
                0.4 + j * 0.8,
                z + w * 0.5 * kk,
                w * 0.16,
                0.42,
                0.06,
                r() > 0.3 ? '#ffe2a0' : '#bfe6ff',
                { em: 1 },
              );
            } else if (0) {
            }
      if (tws)
        for (let i = 0; i < 60; i++) {
          const f = i / 60;
          for (let q = 0; q < 4; q++) {
            const a = (Math.PI / 4) * 0 + f * 14 * tws + q * 1.5708 + 0.785;
            b.glow(x + Math.sin(a) * w * 0.72, f * h, z + Math.cos(a) * w * 0.72, '#ffb36b', 0.55);
          }
        }
      b.glow(x, h + 0.4, z, '#ff6a5a', 2);
    };
    tw(-6, -6, 3, 20, g[0], 0.8);
    tw(-2.4, -8, 2.8, 24, g[1], 0.55);
    tw(1.2, -5.5, 2.8, 15, g[2], 1, 0.11);
    tw(5, -7.5, 3, 22, '#b9784a', 0.7);
    tw(8.4, -5, 2.6, 16, g[3]);
    tw(-9.6, -5, 2.6, 13, g[2]);
    tw(4, -3, 2.4, 10, g[3]);
    tw(-4, -2.6, 2.4, 9, g[1]);
    b.box(0, 0.02, 4, 34, 0.12, 7, '#5f93b5');
    b.box(0, 0, -0.2, 30, 0.7, 0.6, '#aab2c4');
    b.box(0, 0, 8.4, 34, 0.6, 2, '#cfd4e0');
    for (let i = 0; i < 9; i++) {
      b.lamp(-12 + i * 3, 8.6, 2.2);
      b.bare(-10.6 + i * 3, 9.4, 1.4);
    }
    b.person(-1, 8.2, '#c5303a', 0.9);
    b.person(0, 8.2, '#2a62b8', 0.9);
    return { b, h: 8.4, d: 74, az: 0.16, el: 0.3 };
  },
  depo() {
    const b = new B();
    for (let i = 0; i < 4; i++) {
      const x = -7.5 + i * 5;
      b.box(x, 0, -2, 4.9, 3.6, 9, '#a5483a');
      b.roof(x, 3.6, -2, 9.2, 2, 5.1, '#6c8894', { ry: Math.PI / 2 });
      b.arch(x, 2, 2.55, 1.3, 0.25, 0.15, WHITE);
      b.box(x, 0, 2.52, 2.6, 2, 0.1, '#ffcf70', { em: 1 });
      b.add(new T.CylinderGeometry(1.3, 1.3, 0.1, 20, 1, false, 0, Math.PI), '#ffcf70', x, 2, 2.52, { rx: Math.PI / 2, rz: 0, em: 1 });
      b.glow(x, 5.8, 2.7, '#ffd27a', 1.6);
    }
    const f = [
      ['#e8a62c', '#c5303a'],
      ['#f3dcc0', '#6b3d22'],
      ['#4c9a4a', '#f3eee0'],
    ];
    bowl(b, -5, 7, 0.9, '#d8782c');
    bowl(b, 0, 7.6, 0.9, '#a3202c');
    b.cyl(5, 0.1, 7, 1.9, 0.25, '#e0a04c', { s: 24 });
    b.cyl(5, 0.35, 7, 1.65, 0.06, '#d8432c', { s: 24 });
    for (let i = 0; i < 7; i++)
      b.sph(
        5 + Math.cos(i * 2.2) * 1.1 * (0.4 + i / 10),
        0.42,
        7 + Math.sin(i * 2.2) * 1.1 * (0.4 + i / 10),
        0.24,
        i % 2 ? '#fdf3d6' : '#4c9a4a',
      );
    b.garland([-10, 5.4, 4], [10, 5.4, 4], 34, 1.4, ['#ffd45e', '#ff9f5a']);
    people(b, 9, 16, 1.4, 4.4, 67);
    return { b, h: 3, d: 54, az: -0.35, steam: 1, steamAt: [0, -1, 7.6] };
  },
  cosmos() {
    const b = new B();
    for (let i = 0; i < 34; i++) {
      const f = i / 34,
        k = (v) => [-7 * Math.pow(1 - v, 2.4) + 3, v * 19];
      const [x0, y0] = k(f),
        [x1, y1] = k(f + 1 / 34);
      const w = 4.6 * Math.pow(1 - f, 1.5) + 0.5,
        l = Math.hypot(x1 - x0, y1 - y0);
      b.add(new T.BoxGeometry(w * 0.75, l * 1.08, w), i % 2 ? '#7f95b5' : '#92a7c4', (x0 + x1) / 2, (y0 + y1) / 2, 0, {
        rz: -Math.atan2(x1 - x0, y1 - y0),
      });
    }
    b.cyl(3, 18.8, 0, 0.75, 2.4, '#ffffff', { rt: 0.55 });
    b.cone(3, 21.2, 0, 0.55, 1.6, RED);
    for (let i = 0; i < 3; i++) b.box(3 + Math.cos(i * 2.1) * 0.45, 18.6, Math.sin(i * 2.1) * 0.45, 0.3, 0.9, 0.1, RED, { ry: -i * 2.1 });
    b.box(-2, 0, -1, 15, 2.2, 7, '#cfc8bd');
    b.box(-2, 2.2, -1, 15.2, 0.2, 7.2, SNOW);
    b.wins(-2, 0.4, 2.55, 13, 1.4, 8, 1, { hh: 1.2, ww: 1 });
    b.cyl(7, 0, 5, 0.3, 1, '#9aa0b2');
    b.sph(7, 2.1, 5, 1.1, '#c9d4e4');
    for (let i = 0; i < 4; i++)
      b.add(new T.CylinderGeometry(0.03, 0.05, 3.6, 5), '#c9d4e4', 7 + (i % 2 ? 1.2 : -1.2), 1.2, 5 + (i > 1 ? 1 : -1), {
        rz: i % 2 ? 0.75 : -0.75,
      }); // sputnik
    b.cyl(-6.5, 0, 6, 0.55, 1.5, '#e9742c', { rt: 0.75 });
    b.sph(-6.5, 2.05, 6, 0.72, WHITE);
    b.sph(-6.5, 2.08, 6.25, 0.55, '#2c3a5c');
    for (const s of [1, -1]) {
      b.add(new T.CapsuleGeometry(0.2, 0.9, 4, 8), '#e9742c', -6.5 + s * 0.95, 1.35 + (s > 0 ? 0.45 : 0), 6, { rz: s > 0 ? -2.4 : 0.3 });
      b.cyl(-6.5 + s * 0.28, -0.2, 6, 0.24, 0.6, WHITE);
    }
    b.tree(-9, 1.5, 1.2);
    b.tree(9, -2, 1.3);
    people(b, 6, 8, 1.6, 7.6, 71);
    return { b, h: 8.6, d: 70, az: 0.3 };
  },
  vdnkh() {
    const b = new B();
    const c = '#f6eccf';
    b.box(0, 0, -5, 16, 3.6, 7, c);
    b.box(0, 3.6, -5, 9, 3, 6, c);
    b.box(0, 6.6, -5, 5.4, 2.6, 4.6, c);
    b.box(0, 9.2, -5, 3, 2, 3, c);
    b.cyl(0, 11.2, -5, 1, 1.4, c, { rt: 0.7 });
    b.cyl(0, 12.6, -5, 0.6, 5, GOLD, { rt: 0.06, s: 8 });
    b.sph(0, 17.8, -5, 0.36, GOLD);
    for (const [y, w, d] of [
      [3.6, 16.3, 7.3],
      [6.6, 9.3, 6.3],
      [9.2, 5.6, 4.8],
    ])
      b.box(0, y, -5, w, 0.22, d, SNOW);
    for (let i = 0; i < 14; i++) b.cyl(-7.4 + i * 1.138, 0, -1.2, 0.24, 3.4, WHITE, { s: 10 });
    b.box(0, 3.3, -1.3, 16, 0.5, 0.9, c);
    b.wins(0, 4, -1.95, 8, 2.2, 6, 1);
    b.wins(0, 0.3, -1.48, 15, 2.6, 12, 1);
    b.cyl(-7, 0, 6, 2.7, 0.5, '#d8ccb8');
    b.cyl(-7, 0.5, 6, 2.4, 0.1, '#b9e2f3');
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785;
      b.cyl(-7 + Math.cos(a) * 1.6, 0.5, 6 + Math.sin(a) * 1.6, 0.16, 1.2, GOLD, { rt: 0.1, s: 8 });
      b.sph(-7 + Math.cos(a) * 1.6, 1.85, 6 + Math.sin(a) * 1.6, 0.16, GOLD);
    }
    b.cyl(-7, 0.5, 6, 0.5, 1.5, GOLD, { rt: 0.8 }); // Vostok on gantry
    b.cyl(7.5, 2, 4, 0.62, 7.4, '#f2f4f8');
    b.cone(7.5, 9.4, 4, 0.62, 2, '#5b8a5a');
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.4;
      b.cyl(7.5 + Math.cos(a) * 0.95, 1.8, 4 + Math.sin(a) * 0.95, 0.5, 4.8, '#e8ebf2', { rt: 0.08 });
      b.cyl(7.5 + Math.cos(a) * 0.95, 1.4, 4 + Math.sin(a) * 0.95, 0.35, 0.5, RED, { rt: 0.5 });
    }
    for (const s of [1, -1]) {
      b.box(7.5 + s * 1.9, 0, 3.4, 0.35, 8, 0.35, '#8b93a8');
      b.box(7.5 + s * 1.2, 5.8, 3.6, 1.4, 0.25, 0.3, '#8b93a8');
    }
    b.box(7.5, 0, 4, 4.6, 0.8, 3.4, '#8b93a8');
    people(b, 9, 10, 4, 7, 73);
    return { b, h: 6.4, d: 68, az: -0.3 };
  },
  lagman() {
    const b = new B();
    b.cyl(0, 0, 0, 5.6, 0.3, '#2b6f8a', { s: 32 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283;
      b.cyl(Math.cos(a) * 4.8, 0.3, Math.sin(a) * 4.8, 0.35, 0.04, i % 2 ? '#f0c84a' : '#f3eee0', { s: 4 });
    }
    bowl(b, 0, 0, 1.35, '#c96a24');
    const r = rng(9);
    for (let i = 0; i < 26; i++)
      b.add(new T.TorusGeometry(0.35 + r() * 1.1, 0.085, 6, 22, 4), '#f6dfa0', (r() - 0.5) * 1, 1.62 + r() * 0.22, (r() - 0.5) * 1, {
        rx: Math.PI / 2 + (r() - 0.5) * 0.3,
      });
    for (let i = 0; i < 14; i++)
      b.sph((r() - 0.5) * 2.6, 1.72 + r() * 0.2, (r() - 0.5) * 2.6, 0.17, ['#c5303a', '#4c9a4a', '#7a3f22'][i % 3]);
    b.cyl(4.1, 0.3, -2.2, 0.9, 1.2, '#2a62b8', { rt: 0.7 });
    b.sph(4.1, 1.5, -2.2, 0.72, '#f3f1ec', { half: 1 });
    b.cyl(-4, 0.3, -2, 1.3, 0.3, '#e0a04c');
    b.tor(-4, 0.65, -2, 0.95, 0.32, '#e9b465', { rx: Math.PI / 2 });
    b.house(-8, -8, 6, 4, 4, '#e2b36a');
    b.house(8, -8, 6, 4, 4, '#f0dfb8');
    b.arch(0, 3, -8, 2, 0.8, 2, '#2b8a9a');
    b.box(-2.4, 0, -8, 0.8, 3, 2, '#2b8a9a');
    b.box(2.4, 0, -8, 0.8, 3, 2, '#2b8a9a');
    return { b, h: 2.2, d: 40, az: -0.3, el: 0.55, steam: 1 };
  },
  novodevichy() {
    const b = new B();
    b.box(0, 0.02, 7.5, 24, 0.12, 7, '#a6d6ea');
    wall(b, 0, 1.4, 22, 2);
    b.box(0, 1.9, 1.4, 22, 0.16, 0.9, WHITE);
    for (const x of [-11, -5.5, 5.5, 11]) {
      b.cyl(x, 0, 1.4, 1.3, 3.4, WHITE, { s: 16 });
      b.cyl(x, 3.4, 1.4, 1.5, 0.9, BRICK, { s: 16 });
      for (let i = 0; i < 8; i++) b.box(x + Math.cos(i * 0.785) * 1.35, 4.3, 1.4 + Math.sin(i * 0.785) * 1.35, 0.35, 0.5, 0.35, WHITE);
    }
    b.box(0, 0, 1.4, 3.6, 4, 2.4, BRICK);
    b.box(0, 4, 1.4, 3.9, 0.3, 2.7, WHITE);
    for (const x of [-1.2, 0, 1.2]) {
      b.cyl(x, 4.3, 1.4, 0.3, 0.7, WHITE);
      b.onion(x, 5, 1.4, 0.45, GOLD);
    }
    b.arch(0, 1.1, 2.7, 0.7, 0.2, 0.15, WHITE);
    church(b, -3.6, -5, 5, 5, WHITE, '#9fb0bf', 5, 1.2);
    for (let i = 0; i < 5; i++) {
      b.cyl(5, i * 2.1, -5, 1.5 - i * 0.2, 2.1, i % 2 ? '#c9654b' : BRICK, { s: 8 });
      b.cyl(5, i * 2.1 + 2, -5, 1.6 - i * 0.2, 0.2, WHITE, { s: 8 });
    }
    b.onion(5, 10.6, -5, 0.9, GOLD);
    for (let i = 0; i < 7; i++) b.bare(-10 + i * 3.4, 3.3, 1.2);
    people(b, 5, 14, 0.8, 3.6, 79);
    return { b, h: 4.6, d: 58, az: 0.3 };
  },
  cable() {
    const b = new B();
    b.sph(0, -9, -8, 16, SNOW, { half: 0 });
    const y = 5.6,
      z = -9,
      c = '#e6d3ae';
    b.box(0, y, z, 12, 3.2, 3.4, c);
    for (const s of [1, -1]) {
      b.box(s * 5.4, y, z, 2.4, 5, 3, c);
      b.cone(s * 5.4, y + 5, z, 0.5, 1.6, GOLD);
    }
    b.box(0, y, z, 5, 7.6, 4, c);
    b.box(0, y + 7.6, z, 3.4, 3, 3.2, c);
    b.box(0, y + 10.6, z, 2, 1.8, 2, c);
    b.cone(0, y + 12.4, z, 0.8, 4, GOLD, { s: 8 });
    b.sph(0, y + 16.5, z, 0.28, '#ff5555', { em: 1 });
    b.glow(0, y + 16.5, z, '#ffcf5a', 2.4);
    b.wins(0, y + 0.8, z + 2.05, 4.4, 6.4, 5, 7);
    b.wins(-3.8, y + 0.5, z + 1.75, 2, 2.4, 3, 2);
    b.wins(3.8, y + 0.5, z + 1.75, 2, 2.4, 3, 2);
    for (const s of [1, -1]) b.wins(s * 5.4, y + 0.5, z + 1.55, 1.9, 4, 3, 4);
    const r = rng(15);
    for (let i = 0; i < 26; i++) {
      const x = -13 + r() * 26,
        zz = -5 + r() * 8,
        yy = Math.sqrt(Math.max(0, 256 - x * x - (zz + 8) ** 2)) - 9;
      if (yy > -0.4 && Math.abs(x - 7) > 1.6) b.tree(x, zz, 0.8 + r() * 0.4, 0, yy - 0.2);
    }
    b.box(0, 0.02, 11, 30, 0.12, 5, '#7fb6d3');
    for (const [x, zz, h] of [
      [7, 13, 7],
      [7, 3, 11],
    ]) {
      b.cyl(x, 0, zz, 0.4, h, '#c3ccd9', { rt: 0.25 });
      b.box(x, h, zz, 3, 0.3, 0.5, '#8b93a8');
    }
    return {
      b,
      h: 7,
      d: 74,
      az: -0.28,
      extra(g, M) {
        const cs = [];
        for (let i = 0; i < 6; i++) {
          const w = new B();
          w.box(0, -1.9, 0, 1.3, 1.3, 1.6, i % 2 ? RED : '#e8a62c');
          w.box(0, -1.4, 0, 1.36, 0.55, 1.4, '#ffe9b0', { em: 1 });
          w.box(0, -0.6, 0, 0.08, 0.7, 0.08, '#2c3040');
          const q = w.build(M);
          g.add(q);
          cs.push(q);
        }
        const P = [new T.Vector3(0, 3, 24), new T.Vector3(0, 7.2, 13), new T.Vector3(0, 11.2, 3), new T.Vector3(0, 13, -9)],
          cv = new T.CatmullRomCurve3(P);
        for (const x of [5.8, 8.2]) {
          const m = new T.Mesh(new T.TubeGeometry(cv, 30, 0.05, 4), new T.MeshBasicMaterial({ color: '#39415c' }));
          m.position.x = x;
          g.add(m);
        }
        return (t) =>
          cs.forEach((q, i) => {
            let f = (t * 0.06 + i / 3) % 1;
            const up = i % 2;
            cv.getPoint(up ? f : 1 - f, q.position);
            q.position.x = up ? 5.8 : 8.2;
          });
      },
    };
  },
  gorky() {
    const b = new B();
    const c = '#f0e4c6';
    for (const x of [-5, 5]) {
      b.box(x, 0, -6, 3.4, 7, 3, c);
      for (const q of [-1.2, 0, 1.2]) b.cyl(x + q, 0, -4.4, 0.2, 6.6, WHITE, { s: 8 });
    }
    b.box(0, 7, -6, 14, 2, 3.4, c);
    b.box(0, 9, -6, 14.3, 0.3, 3.7, SNOW);
    for (const x of [-2, 2]) b.cyl(x, 0, -5, 0.4, 7, WHITE, { s: 12 });
    b.cyl(0, 9.2, -6, 0.9, 0.5, GOLD);
    b.sph(0, 10.3, -6, 0.55, GOLD);
    for (let i = 0; i <= 28; i++) b.glow(-7 + i * 0.5, 7, -4.1, '#ffd27a', 0.7);
    b.cyl(0, 0.02, 6, 8, 0.12, '#c4e8f6', { s: 40 });
    b.tree(0, 3, 3.6, 110);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * 6.283;
      b.glow(Math.cos(a) * 8.1, 0.5, 6 + Math.sin(a) * 8.1, ['#7fe3ff', '#ffd45e', '#ff7bd0'][i % 3], 0.8);
    }
    for (const x of [-10.5, 10.5]) {
      b.cyl(x, 0, 6, 0.9, 0.6, '#39415c', { rt: 1.1 });
      b.cone(x, 0.5, 6, 0.6, 1.5, '#ff9a3a', { em: 1, s: 7 });
      b.glow(x, 1.2, 6, '#ff8a3a', 4.5);
    }
    return {
      b,
      h: 5,
      d: 64,
      az: 0.3,
      extra(g, M) {
        const cs = [];
        for (let i = 0; i < 12; i++) {
          const w = new B();
          w.person(0, 0, ['#c5303a', '#2a62b8', '#e8a62c', '#2f8a5b'][i % 4], 0.75);
          const q = w.build(M);
          g.add(q);
          cs.push(q);
        }
        return (t) =>
          cs.forEach((q, i) => {
            const a = t * (0.5 + (i % 3) * 0.08) + i * 0.55,
              r = 5 + (i % 3) * 1.1;
            q.position.set(Math.cos(a) * r, 0.15, 6 + Math.sin(a) * r);
            q.rotation.set(0, -a, 0.16);
          });
      },
    };
  },
};
export { plane, addSteam, steam };
