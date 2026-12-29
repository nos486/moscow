import * as T from 'three';
import { B, MARKS, plane, addSteam, steam, rng } from './marks.js';
import { METRES, places, river, canal, lines, legSegments, distanceToPath } from './layout.js';
import { lightAt } from './light.js';
import trip, { originOf, versions } from './plan.js';

const FOV = 40;
const TAN = Math.tan((FOV / 2) * (Math.PI / 180));
const OVERVIEW_FROM = 150; // camera distance where the map view begins; closer than this the camera holds on to one place
const RELEASE_FROM = 190; // and further than this it lets go again
const OVERVIEW_MINUTE = 800; // full daylight, so the map reads clearly
const FARTHEST = 14000;
const CITY = 1950; // radius of the built-up area; beyond it only woods
const DETAIL = 78; // small houses stand this close to a landmark, whole blocks further out
const FOOTPRINT = 11; // half the width of a typical landmark model
// Who stays when landmarks grow on the map and there is no room for all of them.
const FAMOUS = ['basil', 'redsq', 'cathedrals', 'saviour', 'bolshoi', 'vdnkh', 'cosmos', 'ferris', 'novodevichy', 'cable'];
const HOUSES = ['#e8cfae', '#dca894', '#ecdcb8', '#b7cbd0', '#d8b9b4', '#cfd4dd', '#e2c08c', '#c7b3a2'];

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, u) => a + (b - a) * u;
const ramp = (a, b, x) => {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const shortestTurn = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

/* ---------- materials ---------- */

const pointsMaterial = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
  uniforms: { strength: { value: 1 }, focal: { value: 1 }, largest: { value: 220 } },
  vertexShader: `attribute float size;attribute vec3 color;varying vec3 c;uniform float focal,largest;
    void main(){c=color;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(size*focal/-m.z,1.5,largest);}`,
  fragmentShader: `varying vec3 c;uniform float strength;
    void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float a=pow(1.-d,2.2)*.75+smoothstep(.34,.18,d);
    gl_FragColor=vec4(mix(c,vec3(1.),smoothstep(.3,.05,d)*.6),a*strength);}`,
});

const M = {
  lit: new T.MeshLambertMaterial({ vertexColors: true }),
  gold: new T.MeshPhongMaterial({
    vertexColors: true,
    shininess: 60,
    specular: '#ffe9a8',
    emissive: '#7a4a00',
    emissiveIntensity: 0.5,
  }),
  em: new T.MeshBasicMaterial({ vertexColors: true }),
  pts: pointsMaterial,
};

function windowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = rng(42);
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 8; i++)
    for (let j = 1; j < 8; j++) {
      const q = r();
      g.fillStyle = q > 0.55 ? ['#ffcf7a', '#ffe0a0', '#ffb868'][(i * j) % 3] : q > 0.3 ? '#4a3420' : '#0a0a14';
      g.fillRect(i * 16 + 4, j * 16 + 4, 8, 9);
    }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

/* ---------- ribbons: metro lines, routes, river ---------- */

function ribbonGeometry(points) {
  const position = [];
  const normal2 = [];
  const side = [];
  const along = [];
  const index = [];
  let length = 0;
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (i) length += Math.hypot(p[0] - a[0], p[1] - a[1]);
    for (const s of [1, -1]) {
      position.push(p[0], 0.25, p[1]);
      normal2.push(-(b[1] - a[1]) / l, (b[0] - a[0]) / l);
      side.push(s);
      along.push(length);
    }
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal2', new T.Float32BufferAttribute(normal2, 2));
  g.setAttribute('side', new T.Float32BufferAttribute(side, 1));
  g.setAttribute('along', new T.Float32BufferAttribute(along, 1));
  g.setIndex(index);
  g.userData.length = length;
  return g;
}

function ribbon(points, color, { offset = 0, dash = 0, order = 2 } = {}) {
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      width: { value: 1 },
      color: { value: new T.Color(color) },
      opacity: { value: 1 },
      offset: { value: offset },
      dash: { value: dash },
      from: { value: -1 },
      to: { value: 1e9 },
    },
    vertexShader: `attribute float along,side;attribute vec2 normal2;varying float vL;varying float vs;uniform float width,offset;
      void main(){vL=along+offset;vs=side;vec3 p=position;p.xz+=normal2*side*width;p.y+=width*.12+max(0.,width-3.)*.7;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying float vL;varying float vs;uniform vec3 color;uniform float opacity,dash,width,from,to;
      void main(){if(vL<from||vL>to)discard;if(dash>0.&&fract(vL/(width*dash))>.55)discard;float e=abs(vs);
      gl_FragColor=vec4(mix(vec3(1.),color,smoothstep(.98,.72,e)),opacity*smoothstep(1.,.8,e));
      #include <colorspace_fragment>
      }`,
  });
  const m = new T.Mesh(ribbonGeometry(points), material);
  m.frustumCulled = false;
  m.renderOrder = order;
  return m;
}

// `depth` pushes a strip behind the ones above it, so they do not flicker from far away.
function groundStrip(points, width, color, y, depth) {
  const g = ribbonGeometry(points);
  const p = g.attributes.position;
  const n = g.attributes.normal2;
  const s = g.attributes.side;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * s.getX(i) * width, y, p.getZ(i) + n.getY(i) * s.getX(i) * width);
  const up = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) up[i * 3 + 1] = 1;
  g.setAttribute('normal', new T.BufferAttribute(up, 3));
  const m = new T.Mesh(
    g,
    new T.MeshLambertMaterial({
      color,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: depth,
      polygonOffsetUnits: depth * 4,
    }),
  );
  m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
}

const smooth = (points) =>
  new T.CatmullRomCurve3(
    points.map((p) => new T.Vector3(p[0], 0, p[1])),
    false,
    'centripetal',
  )
    .getPoints(points.length * 5)
    .map((v) => [v.x, v.z]);

/* ---------- scene ---------- */

export class MoscowScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.camera = new T.PerspectiveCamera(FOV, 1, 1, 60000);
    this.scene = new T.Scene();
    this.scene.fog = new T.Fog('#fff', 100, 900);

    this.marks = new Map(); // key -> { group, mark, animate, focusedAt }
    this.route = [];
    this.day = 0;
    this.stop = null;
    this.wandered = false; // the visitor moved the map, so it stays where they left it
    this.onHold = () => {}; // (key) the visitor zoomed in on a place
    this.onRelease = () => {}; // the visitor zoomed out of it
    this.free = { left: 0, right: 0, top: 0, bottom: 0 };
    this.view = { x: 0, z: 0, h: 0, d: 700, az: -0.5, el: 0.7, ox: 0, oy: 0, minute: OVERVIEW_MINUTE };
    this.flight = null;
    this.idleSince = 0;
    this.now = 0;
    this.maxRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.ratio = this.maxRatio;
    this.slowFrames = [];
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.#ground();
    this.#city();
    this.#snow();
    this.resize();
  }

  /* ----- building ----- */

  #ground() {
    const { scene } = this;
    this.sky = new T.Mesh(
      new T.SphereGeometry(50000, 24, 16),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: { top: { value: new T.Color() }, horizon: { value: new T.Color() } },
        vertexShader: `varying float h;void main(){h=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying float h;uniform vec3 top,horizon;void main(){gl_FragColor=vec4(mix(horizon,top,smoothstep(.0,.42,h)),1.);
          #include <colorspace_fragment>
          }`,
      }),
    );
    this.hemi = new T.HemisphereLight('#fff', '#fff', 1);
    this.sun = new T.DirectionalLight('#fff', 1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0012;
    this.sun.shadow.normalBias = 0.12;
    this.lantern = new T.PointLight('#ffb765', 0, 70, 1.4);
    const snowfield = new T.Mesh(
      new T.PlaneGeometry(90000, 90000).rotateX(-Math.PI / 2),
      new T.MeshLambertMaterial({ color: '#e9eefb', polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 16 }),
    );
    snowfield.receiveShadow = true;
    snowfield.position.y = -0.02;
    const bank = smooth(river);
    scene.add(this.sky, this.hemi, this.sun, this.sun.target, this.lantern, snowfield);
    scene.add(groundStrip(bank, 13, '#e2e6f0', 0.02, 2), groundStrip(bank, 11.5, '#7fb0cf', 0.08, 0));
    const ditch = smooth(canal);
    scene.add(groundStrip(ditch, 5, '#e2e6f0', 0.02, 2), groundStrip(ditch, 4, '#7fb0cf', 0.08, 0));
    this.metro = lines.map((l) => ribbon(l.points, l.color, { order: 1 }));
    scene.add(...this.metro);

    this.bead = new T.Group();
    this.bead.add(
      new T.Mesh(new T.SphereGeometry(1, 20, 14), new T.MeshBasicMaterial({ color: '#ffffff', fog: false })),
      new T.Mesh(new T.SphereGeometry(0.68, 20, 14).translate(0, 0.5, 0), new T.MeshBasicMaterial({ color: '#ff3b4a', fog: false })),
    );
    this.bead.visible = false;
    scene.add(this.bead);
  }

  #city() {
    const spots = [...places.values()];
    const roads = versions.flatMap((stops) =>
      stops.slice(1).map((s, i) => legSegments(stops[originOf(stops, i + 1)], s).flatMap((q) => q.points)),
    );
    const R = rng(1180);
    const nearest = (x, z) => Math.min(...spots.map((s) => Math.hypot(x - s[0], z - s[1])));
    const open = (x, z, half) =>
      distanceToPath(x, z, river) > 14 + half &&
      distanceToPath(x, z, canal) > 5 + half &&
      roads.every((p) => distanceToPath(x, z, p) > 2 + half);
    const jitter = (size) => (R() - 0.5) * size;
    const color = () => HOUSES[(R() * HOUSES.length) | 0];
    const houses = [];
    const blocks = [];
    const firs = [];

    const cells = new Map();
    const CELL = 8.2;
    const reach = Math.ceil(DETAIL / CELL);
    for (const [sx, sz] of spots)
      for (let i = -reach; i <= reach; i++)
        for (let j = -reach; j <= reach; j++) {
          const [gx, gz] = [Math.round(sx / CELL) + i, Math.round(sz / CELL) + j];
          cells.set(`${gx},${gz}`, [gx * CELL, gz * CELL]);
        }
    for (const [gx, gz] of cells.values()) {
      const [x, z] = [gx + jitter(1.8), gz + jitter(1.8)];
      const near = nearest(x, z);
      if (near > DETAIL || near < 19.5 || R() > 0.92 || !open(x, z, 2.8)) continue;
      if (R() < 0.08 || Math.hypot(x, z) > CITY) firs.push([x, z, 1.2 + R() * 1.4]);
      else houses.push([x, z, 3.6 + R() * 2.8, (1.6 + R() * R() * 5) * (near < 32 ? 0.62 : 1), 3.6 + R() * 2.8, color()]);
    }

    const BLOCK = 24;
    const edge = CITY + 500;
    for (let gx = -edge; gx <= edge; gx += BLOCK)
      for (let gz = -edge; gz <= edge; gz += BLOCK) {
        const r = Math.hypot(gx, gz);
        if (r > edge || R() > (r > CITY ? 0.3 : mix(0.95, 0.7, r / CITY))) continue;
        const [x, z] = [gx + jitter(4), gz + jitter(4)];
        if (nearest(x, z) < DETAIL + 9 || !open(x, z, 9)) continue;
        if (r > CITY || R() < 0.06) for (let i = 0; i < 3; i++) firs.push([x + jitter(18), z + jitter(18), 2.4 + R() * 2.4]);
        else blocks.push([x, z, 12 + R() * 7, 2.4 + R() * R() * 7, 12 + R() * 7, color()]);
      }

    const walls = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const { uv, normal } = walls.attributes;
    for (let i = 0; i < uv.count; i++)
      normal.getY(i) ? uv.setXY(i, 0.01, 0.99) : uv.setXY(i, uv.getX(i) * 0.5 + 0.25, uv.getY(i) * 0.37 + 0.37);
    this.houseMaterial = new T.MeshLambertMaterial({ emissiveMap: windowTexture(), emissive: '#ffffff' });
    // Snow on every roof, whatever the colour of the walls.
    this.houseMaterial.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <color_vertex>',
        '#include <color_vertex>\nvColor.rgb = mix(vColor.rgb, vec3(.89, .92, 1.), step(.5, normal.y));',
      );
    };
    const fir = new B().cone(0, 0.2, 0, 0.9, 1.9, '#2a6b52', { s: 7 }).cone(0, 1.1, 0, 0.66, 1.5, '#e9f0fa', { s: 7 }).build(M)
      .children[0].geometry;
    const wide = walls.clone();
    for (let i = 0; i < uv.count; i++) if (!normal.getY(i)) wide.attributes.uv.setXY(i, (uv.getX(i) - 0.25) * 2, uv.getY(i));

    const m4 = new T.Matrix4();
    const tint = new T.Color();
    const straight = new T.Quaternion();
    const instances = (geometry, material, items) => {
      const mesh = new T.InstancedMesh(geometry, material, items.length);
      items.forEach(([x, z, w, h = w, d = w, c], i) => {
        mesh.setMatrixAt(i, m4.compose(new T.Vector3(x, 0, z), straight, new T.Vector3(w, h, d)));
        if (c) mesh.setColorAt(i, tint.set(c));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      this.scene.add(mesh);
      return mesh;
    };
    // Split into tiles, so only the part of the city in view is drawn.
    const tiled = (geometry, material, items) => {
      const tiles = new Map();
      for (const item of items) {
        const key = `${Math.round(item[0] / 700)},${Math.round(item[1] / 700)}`;
        tiles.has(key) ? tiles.get(key).push(item) : tiles.set(key, [item]);
      }
      return [...tiles.values()].map((tile) => instances(geometry, material, tile));
    };
    tiled(wide, this.houseMaterial, blocks);
    this.smallThings = [...tiled(walls, this.houseMaterial, houses), ...tiled(fir, M.lit, firs)];
  }

  #snow() {
    const N = 700;
    const r = rng(5);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: N * 3 }, r), 3));
    g.setAttribute(
      'size',
      new T.Float32BufferAttribute(
        Array.from({ length: N }, () => 0.35 + r() * 0.8),
        1,
      ),
    );
    this.snow = new T.Points(
      g,
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { t: { value: 0 }, c: { value: new T.Vector3() }, s: { value: 60 }, focal: { value: 1 } },
        vertexShader: `attribute float size;uniform float t,s,focal;uniform vec3 c;
          void main(){vec3 p=position;p.y-=t*(.05+.03*size);p.x+=sin(t*.6+position.z*40.)*.012+t*.012;p=(fract(p-c/s)-.5)*s+c;
          vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(size*s*.0075*focal/max(1.,-m.z),1.,focal*.0065);}`,
        fragmentShader: `void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(1.,1.,1.,smoothstep(1.,.35,d)*.85);}`,
      }),
    );
    this.snow.frustumCulled = false;
    this.snow.renderOrder = 9;
    this.scene.add(this.snow);
  }

  #buildMark(key) {
    if (this.marks.has(key)) return;
    const mark = MARKS[key]();
    const group = mark.b.build(M);
    delete mark.b;
    const [x, z] = places.get(key);
    group.position.set(x, 0, z);
    this.scene.add(group);
    let animate = mark.extra?.(group, M);
    if (mark.steam) {
      const i = addSteam(group);
      if (mark.steamAt) group.children[i].position.set(mark.steamAt[0], 0.2, mark.steamAt[2]);
      animate = steam(i);
    }
    if (key === 'airport') animate = this.#airliner(group);
    this.marks.set(key, { group, mark, animate, focusedAt: -1e9, size: 1 });
  }

  // Lands on the first day, takes off on the last one.
  #airliner(group) {
    const b = new B();
    plane(b, 1.35);
    const jet = b.build(M);
    group.add(jet);
    return (t, _, since) => {
      if (this.day === trip.days.length - 1) {
        const q = Math.max(0, (since % 14) - 3);
        jet.position.set(-9 + q * q * 3.2, 1.5 + Math.max(0, q - 1.5) ** 1.8 * 3.4, 5);
        jet.rotation.z = ramp(1.2, 2.2, q) * 0.24;
        jet.visible = q < 8;
      } else {
        const q = clamp(since / 4.5);
        jet.position.set(mix(-95, 4, 1 - (1 - q) ** 3), 1.5 + 26 * (1 - clamp(q / 0.62)) ** 2, 5);
        jet.rotation.z = 0;
        jet.visible = true;
      }
    };
  }

  // A visitor may jump to a place before its turn to be built has come.
  #mark(key) {
    if (!this.marks.has(key)) this.#buildMark(key);
    return this.marks.get(key);
  }

  // Builds the landmarks one by one so the page stays responsive; `first` keys come first.
  async build(first, onReady) {
    const order = [...new Set([...first, ...places.keys()])];
    let ready = false;
    for (const key of order) {
      if (!ready && !first.includes(key)) {
        ready = true;
        onReady();
      }
      this.#mark(key);
      this.renderer.shadowMap.needsUpdate = true;
      await new Promise((r) => setTimeout(r));
    }
    if (!ready) onReady();
  }

  /* ----- what is shown ----- */

  setDay(index) {
    this.day = index;
    for (const { mesh } of this.route) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.route = [];
    const { stops } = trip.days[index];
    this.dayKeys = new Set(stops.map((s) => s.key));
    stops.slice(1).forEach((stop, i) => {
      const segments = legSegments(stops[originOf(stops, i + 1)], stop);
      const path = segments.flatMap((s) => s.points);
      let offset = 0;
      const meshes = segments.map((s) => {
        const mesh = ribbon(s.points, s.color ?? '#ff5a4a', { offset, dash: s.color ? 0 : 3.2 });
        offset += mesh.geometry.userData.length;
        return mesh;
      });
      for (const mesh of meshes) {
        if (offset > 36) {
          mesh.material.uniforms.from.value = 12.5;
          mesh.material.uniforms.to.value = offset - 12.5;
        }
        this.scene.add(mesh);
        this.route.push({ mesh, leg: i + 1, path, length: offset, optional: stop.optional });
      }
    });
  }

  // The part of the canvas that no panel covers, in CSS pixels from each edge.
  setFree(insets) {
    this.free = insets;
  }

  #offsets() {
    const { left, right, top, bottom } = this.free;
    return { ox: (right - left) / 2, oy: (bottom - top) / 2 };
  }

  #distanceFor(width, height) {
    const { left, right, top, bottom } = this.free;
    const w = Math.max(80, this.width - left - right) / this.height;
    const h = Math.max(80, this.height - top - bottom) / this.height;
    return Math.max(width / (2 * TAN * w), height / (2 * TAN * h));
  }

  #stopView(index) {
    const stop = trip.days[this.day].stops[index];
    const { mark } = this.#mark(stop.key);
    const [x, z] = places.get(stop.key);
    const d = this.#distanceFor(mark.d * 0.41, mark.d * 0.32);
    return { x, z, h: mark.h, d, az: mark.az, el: mark.el || 0.36, minute: stop.from, ...this.#offsets() };
  }

  // The airport is 28 km out: on a full day it would shrink the city to a dot, so its label waits at the edge instead.
  #dayView() {
    const keys = [...this.dayKeys];
    const spots = (keys.length > 2 ? keys.filter((k) => k !== 'airport') : keys).map((k) => places.get(k));
    const xs = spots.map((s) => s[0]);
    const zs = spots.map((s) => s[1]);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const el = 0.92;
    const d = this.#distanceFor((x1 - x0) * 1.22 + 40, (z1 - z0) * Math.sin(el) * 1.2 + 60);
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, h: 0, d: clamp(d, 220, FARTHEST), az: 0, el, minute: OVERVIEW_MINUTE, ...this.#offsets() };
  }

  showDay(quick) {
    this.stop = null;
    this.wandered = false;
    this.#fly(this.#dayView(), quick ? 0 : 1.6);
  }

  showStop(index, quick) {
    const before = this.stop;
    this.stop = index;
    const entry = this.#mark(trip.days[this.day].stops[index].key);
    const to = this.#stopView(index);
    const far = Math.hypot(to.x - this.view.x, to.z - this.view.z);
    entry.focusedAt = this.now + (far > 5 ? 1.1 : 0);
    const leg = index > 0 && before === originOf(trip.days[this.day].stops, index) && far > 5 ? index : null;
    this.#fly(to, quick ? 0 : far < 5 ? 0.6 : mix(1.5, 3, clamp(far / 1500)), leg);
  }

  // Re-frame after a panel opened or the window changed, keeping the visitor's own angle.
  reframe(quick) {
    if (this.stop === null && this.wandered) return;
    const to = this.stop === null ? this.#dayView() : this.#stopView(this.stop);
    if (this.stop !== null && !this.flight) Object.assign(to, { az: this.view.az, el: this.view.el });
    this.#fly(to, quick ? 0 : 0.6, this.flight?.leg ?? null);
  }

  #fly(to, seconds, leg = null) {
    if (this.calm) seconds = 0;
    const from = { ...this.view };
    to.az = shortestTurn(from.az, to.az);
    const far = Math.hypot(to.x - from.x, to.z - from.z);
    this.flight = { from, to, seconds, start: this.now, leg, climb: Math.max(0, far * 1.1 - 20) };
    this.idleSince = this.now + seconds;
    if (!seconds) this.#fold(1);
  }

  #fold(u) {
    const { from, to, climb } = this.flight;
    const bump = Math.sin(Math.PI * u);
    const v = this.view;
    for (const k of ['x', 'z', 'h', 'az', 'el', 'ox', 'oy', 'minute']) v[k] = mix(from[k], to[k], u);
    const low = Math.max(from.d, to.d);
    v.d = Math.exp(mix(Math.log(from.d), Math.log(to.d), u) + bump * Math.log(Math.max(1, (climb + 70) / low)));
    v.el = Math.min(1.25, v.el + bump * 0.5 * clamp((climb - low * 0.4) / 180));
    if (u >= 1) this.flight = null;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /* ----- visitor input ----- */

  #touched() {
    if (this.flight) {
      const { minute } = this.flight.to;
      this.flight = null;
      this.view.minute = minute;
    }
    this.idleSince = this.now + 4;
    if (this.stop !== null && this.view.d > this.#releaseDistance()) {
      this.stop = null;
      this.onRelease();
    }
    if (this.stop === null) this.wandered = true;
  }

  // Small windows look at a place from further away, so they let go of it later.
  #releaseDistance() {
    return Math.max(RELEASE_FROM, this.#stopView(this.stop).d * 1.5);
  }

  // Dragging moves the map while it is free, and turns around the place while one is held.
  get isFree() {
    return this.stop === null || this.view.d > this.#releaseDistance();
  }

  #groundAt(px, py) {
    const ray = this.#ray(px, py);
    const hit = ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), new T.Vector3());
    return hit && hit.distanceTo(this.camera.position) < this.view.d * 3 ? [hit.x, hit.z] : [this.view.x, this.view.z];
  }

  #ray(px, py) {
    const caster = new T.Raycaster();
    caster.setFromCamera(new T.Vector2((px / this.width) * 2 - 1, 1 - (py / this.height) * 2), this.camera);
    return caster.ray;
  }

  // The place being zoomed in on. One from another day wins only when it is clearly closer.
  #placeNear([x, z]) {
    const distance = (key) => {
      const [px, pz] = places.get(key);
      return Math.hypot(px - x, pz - z) * (this.dayKeys.has(key) ? 1 : 1.6);
    };
    return [...places.keys()].reduce((a, b) => (distance(b) < distance(a) ? b : a));
  }

  // Keeps a held place in the middle even when a touch cut its flight short, and brings back the level, daylit map once it is free.
  #settle(share) {
    const v = this.view;
    const to =
      this.stop === null ? { h: 0, el: Math.max(v.el, 0.7), minute: OVERVIEW_MINUTE, ...this.#offsets() } : this.#stopView(this.stop);
    const keys = this.stop === null ? ['h', 'el', 'ox', 'oy', 'minute'] : ['x', 'z', 'h', 'ox', 'oy', 'minute'];
    if (keys.every((k) => Math.abs(to[k] - v[k]) < 0.01)) return;
    for (const k of keys) v[k] = mix(v[k], to[k], share);
    this.renderer.shadowMap.needsUpdate = true;
  }

  get isOverview() {
    return this.view.d > OVERVIEW_FROM && this.stop === null;
  }

  rotate(dx, dy) {
    this.#touched();
    this.view.az -= dx * 0.006;
    this.view.el = clamp(this.view.el + dy * 0.004, 0.08, 1.35);
  }

  pan(dx, dy) {
    this.#touched();
    const v = this.view;
    const k = (2 * TAN * v.d) / this.height;
    const [sin, cos] = [Math.sin(v.az), Math.cos(v.az)];
    const fwd = (dy * k) / Math.max(0.35, Math.sin(v.el));
    v.x = clamp(v.x - dx * k * cos - fwd * sin, -3000, 2200);
    v.z = clamp(v.z + dx * k * sin - fwd * cos, -5400, 2000);
    this.renderer.shadowMap.needsUpdate = true;
  }

  // Zooms towards a point of the canvas; coming close enough takes hold of the place there.
  zoom(factor, px, py) {
    this.#touched();
    const v = this.view;
    const target = this.stop === null ? this.#groundAt(px, py) : null;
    const d = clamp(v.d * factor, target ? 26 : this.#stopView(this.stop).d * 0.5, FARTHEST);
    if (target) {
      const k = d / v.d;
      v.x = target[0] + (v.x - target[0]) * k;
      v.z = target[1] + (v.z - target[1]) * k;
    }
    v.d = d;
    this.renderer.shadowMap.needsUpdate = true;
    if (target && factor < 1 && d < OVERVIEW_FROM) this.onHold(this.#placeNear(target));
  }

  // Landmark under a point of the canvas, or null.
  pick(px, py) {
    const ray = this.#ray(px, py);
    let best = null;
    let nearest = Infinity;
    for (const [key, { group, mark }] of this.marks) {
      if (!group.visible) continue;
      const s = group.scale.x;
      const ball = new T.Sphere(new T.Vector3(group.position.x, mark.h * s, group.position.z), 12 * s);
      const hit = ray.intersectSphere(ball, new T.Vector3());
      const d = hit?.distanceTo(this.camera.position) ?? Infinity;
      if (d < nearest) [best, nearest] = [key, d];
    }
    return best;
  }

  // Screen position just above a landmark, for its label.
  labelPoint(key) {
    const entry = this.marks.get(key);
    const [x, z] = places.get(key);
    const top = entry ? entry.mark.h * 1.6 * entry.group.scale.x : 8;
    const p = new T.Vector3(x, top, z).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height, visible: p.z < 1 };
  }

  // Length of a kilometre at the middle of the map, in CSS pixels.
  get kilometre() {
    return ((1000 / METRES) * this.height) / (2 * TAN * this.view.d);
  }

  // Seen from afar the landmarks grow to stay readable. Where they would run into each other, the less famous one steps back
  // until the visitor comes closer; none of them ever leaves its real position.
  #sizes(d) {
    const largest = Math.max(mix(1, 1.9, ramp(120, 330, d)), d / 320);
    const current = this.stop === null ? null : trip.days[this.day].stops[this.stop].key;
    const rank = (key) => (key === current ? 0 : this.dayKeys.has(key) ? 1 : 100) + (FAMOUS.indexOf(key) + 1 || 50) / 100;
    const sizes = new Map();
    for (const key of [...this.marks.keys()].sort((a, b) => rank(a) - rank(b))) {
      const wanted = this.dayKeys.has(key) ? largest : mix(1, largest, 0.4);
      const [x, z] = places.get(key);
      let size = wanted;
      for (const [other, taken] of sizes) {
        const [ox, oz] = places.get(other);
        if (taken) size = Math.min(size, Math.hypot(x - ox, z - oz) / FOOTPRINT - taken);
      }
      sizes.set(key, size < wanted * 0.4 ? 0 : size);
    }
    return sizes;
  }

  /* ----- drawing ----- */

  resize() {
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    const focal = (this.height * this.ratio) / 2 / TAN;
    pointsMaterial.uniforms.focal.value = this.snow.material.uniforms.focal.value = focal;
    pointsMaterial.uniforms.largest.value = focal / 12;
  }

  // Slow phones get fewer pixels rather than a stuttering picture.
  #adapt(dt) {
    if (dt > 0.25 || this.marks.size < places.size) return;
    this.slowFrames.push(dt);
    if (this.slowFrames.length < 45) return;
    const median = this.slowFrames.sort((a, b) => a - b)[22];
    this.slowFrames = [];
    if (median > 0.024 && this.ratio > 0.8) {
      this.ratio = Math.max(0.8, this.ratio * 0.8);
      this.resize();
    }
  }

  render(now) {
    const dt = now - this.now;
    this.now = now;
    this.#adapt(dt);
    const v = this.view;
    const { flight } = this;
    const settle = this.calm ? 1 : 1 - Math.exp(-dt * 9);
    let u = 1;
    if (flight) {
      u = ease(clamp((now - flight.start) / flight.seconds));
      this.#fold(u);
    } else {
      this.#settle(settle);
      if (!this.calm && this.stop !== null && now > this.idleSince) v.az += Math.min(dt, 0.1) * 0.05;
    }
    this.#light(v);
    this.#placeCamera(v);
    this.#drawRoute(v, flight, u);

    for (const mesh of this.smallThings) mesh.visible = v.d < 3400; // smaller than a pixel from further out
    const sizes = this.#sizes(v.d);
    for (const [key, entry] of this.marks) {
      const { group, animate, focusedAt } = entry;
      entry.size = mix(entry.size, sizes.get(key), settle);
      group.scale.setScalar(Math.max(entry.size, 0.001));
      group.visible = entry.size > 0.05 && group.position.distanceTo(this.camera.position) < this.scene.fog.far + 20;
      if (group.visible && animate) {
        const since = this.calm ? 1e3 : now - focusedAt;
        animate(now, group, key === 'metro' ? clamp(since / 2) : since);
      }
    }
    const snow = this.snow.material.uniforms;
    snow.t.value = this.calm ? 0 : now;
    snow.s.value = v.d * 1.25;
    snow.c.value.set(v.x, v.h, v.z).lerp(this.camera.position, 0.45);
    this.renderer.render(this.scene, this.camera);
  }

  #light(v) {
    const L = lightAt(v.minute);
    this.sky.material.uniforms.top.value.copy(L.top);
    this.sky.material.uniforms.horizon.value.copy(L.horizon);
    this.scene.fog.color.copy(L.horizon);
    this.scene.fog.near = v.d * 1.25;
    this.scene.fog.far = v.d * 4 + 260;
    this.hemi.color.copy(L.ambient);
    this.hemi.groundColor.copy(L.ground);
    this.hemi.intensity = L.ambientStrength;
    this.sun.color.copy(L.sun);
    this.sun.intensity = L.sunStrength;

    const angle = -1 + ((clamp(v.minute, 540, 1000) - 540) / 460) * 1.9;
    const direction = new T.Vector3(Math.sin(angle) * 0.9, 0.75, 0.55).normalize();
    const reach = Math.min(v.d, 170) * 0.72 + 8;
    this.sun.target.position.set(v.x, 0, v.z);
    this.sun.position.set(v.x, 0, v.z).addScaledVector(direction, 260);
    const box = this.sun.shadow.camera;
    box.left = box.bottom = -reach;
    box.right = box.top = reach;
    box.near = 20;
    box.far = 600;
    box.updateProjectionMatrix();
    this.sun.shadow.intensity = 1 - ramp(110, 175, v.d);
    if (v.d > 175) this.renderer.shadowMap.needsUpdate = false;

    this.houseMaterial.emissiveIntensity = L.night * 0.95;
    M.em.color.setScalar(mix(0.8, 1.15, L.night));
    M.gold.emissiveIntensity = mix(0.35, 0.75, L.night);
    pointsMaterial.uniforms.strength.value = mix(0.3, 0.85, L.night);
    this.lantern.intensity = L.night * 62 * (1 - ramp(90, 200, v.d));
    this.lantern.position.set(v.x + Math.sin(v.az) * 15, 9, v.z + Math.cos(v.az) * 15);
  }

  #placeCamera(v) {
    const { camera } = this;
    camera.near = Math.max(1, v.d * 0.06);
    camera.position.set(
      v.x + Math.sin(v.az) * Math.cos(v.el) * v.d,
      v.h + Math.sin(v.el) * v.d,
      v.z + Math.cos(v.az) * Math.cos(v.el) * v.d,
    );
    camera.lookAt(v.x, v.h, v.z);
    camera.setViewOffset(this.width, this.height, v.ox, v.oy, this.width, this.height);
    camera.updateMatrixWorld();
    this.sky.position.copy(camera.position);
  }

  #drawRoute(v, flight, u) {
    const width = Math.max(0.75, v.d * 0.0065);
    for (const line of this.metro) {
      line.material.uniforms.width.value = width * 0.55;
      line.material.uniforms.opacity.value = 0.4 * ramp(70, 200, v.d);
    }
    const travelling = flight?.leg ?? null;
    this.bead.visible = false;
    for (const { mesh, leg, path, length, optional } of this.route) {
      const { uniforms } = mesh.material;
      const end = length > 36 ? length - 12.5 : 1e9;
      uniforms.width.value = width;
      uniforms.opacity.value =
        leg === travelling || (travelling === null && leg === this.stop) ? 1 : this.stop === null && !optional ? 1 : 0.4;
      uniforms.to.value = leg === travelling ? Math.min(end, u * length) : end;
      if (leg !== travelling || this.bead.visible) continue;
      const [x, z] = pointAlong(path, u * length);
      this.bead.visible = true;
      this.bead.position.set(x, width * 1.1, z);
      this.bead.scale.setScalar(width * 1.35);
    }
  }
}

function pointAlong(path, distance) {
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (distance <= l && l) return [mix(a[0], b[0], distance / l), mix(a[1], b[1], distance / l)];
    distance -= l;
  }
  return path.at(-1);
}
