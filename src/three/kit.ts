import * as THREE from 'three';
import type { Rect } from '../utils/street';
import type { SkyPhase } from '../utils/timeAndSound';

/**
 * 절차적 모델링 도구. 상자와 원기둥 같은 조각을 색이 칠해진 큰 메시 몇 개로 합쳐서
 * 거리 하나를 적은 드로콜로 그린다. 외부 모델이나 텍스처 파일은 쓰지 않는다.
 */

export interface Palette3D {
  top: string;
  horizon: string;
  fogNear: number;
  fogFar: number;
  sun: string;
  sunPower: number;
  /** 해(밤에는 달)의 방향 */
  sunDir: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiPower: number;
  lit: boolean;
  /** 불 켜진 창의 비율 */
  windowRate: number;
  cloud: string;
}

export const PALETTE3D: Record<SkyPhase, Palette3D> = {
  day: {
    top: '#2f86d8', horizon: '#d3e9f3', fogNear: 70, fogFar: 320, sun: '#fff0d2', sunPower: 3.1, sunDir: [0.55, 0.8, 0.45],
    hemiSky: '#cfe6ff', hemiGround: '#c9b69c', hemiPower: 2.3, lit: false, windowRate: 0.12, cloud: '#ffffff',
  },
  dawn: {
    top: '#5c79b8', horizon: '#f8cdb4', fogNear: 50, fogFar: 260, sun: '#ffc79a', sunPower: 2.1, sunDir: [0.8, 0.32, -0.5],
    hemiSky: '#c9cdf0', hemiGround: '#96808a', hemiPower: 1.35, lit: true, windowRate: 0.3, cloud: '#ffe3d4',
  },
  dusk: {
    top: '#34366f', horizon: '#f79a64', fogNear: 45, fogFar: 260, sun: '#ff9a5a', sunPower: 2.3, sunDir: [-0.75, 0.3, -0.6],
    hemiSky: '#9a8fd0', hemiGround: '#8a5f5f', hemiPower: 1.15, lit: true, windowRate: 0.55, cloud: '#f2a58c',
  },
  night: {
    top: '#050917', horizon: '#27335f', fogNear: 35, fogFar: 230, sun: '#9db4ff', sunPower: 0.75, sunDir: [-0.4, 0.8, 0.35],
    hemiSky: '#6076b8', hemiGround: '#3a3048', hemiPower: 1.15, lit: true, windowRate: 0.6, cloud: '#37446f',
  },
};

export function rng(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Layer = 'solid' | 'glow' | 'glass';

interface Bucket {
  position: number[];
  color: number[];
}

export interface Lamp {
  position: THREE.Vector3;
  color: string;
  power: number;
}

export interface SignStyle {
  bg?: string;
  fg?: string;
  border?: string;
  /** 글자를 위에서 아래로 쌓는다 */
  stacked?: boolean;
  /** 뒷면에도 같은 글자를 붙인다 */
  both?: boolean;
  /** 낮에도 빛나는 간판 */
  bright?: boolean;
}

const unit = {
  box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
  ball: new THREE.IcosahedronGeometry(1, 2),
  rock: new THREE.IcosahedronGeometry(1, 1),
};
const tubes = new Map<string, THREE.BufferGeometry>();

function tube(top: number, bottom: number, seg: number, open: boolean) {
  const id = `${(top / Math.max(top, bottom)).toFixed(3)}:${(bottom / Math.max(top, bottom)).toFixed(3)}:${seg}:${open}`;
  let g = tubes.get(id);
  if (!g) {
    const max = Math.max(top, bottom);
    g = new THREE.CylinderGeometry(top / max, bottom / max, 1, seg, 1, open).toNonIndexed();
    tubes.set(id, g);
  }
  return g;
}

const glowTexture = (() => {
  let texture: THREE.Texture | null = null;
  return () => {
    if (texture) return texture;
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.32)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    texture = new THREE.CanvasTexture(c);
    texture.userData.shared = true;
    return texture;
  };
})();

const tmpColor = new THREE.Color();
const tmpVec = new THREE.Vector3();

export class Kit {
  readonly group = new THREE.Group();
  readonly lamps: Lamp[] = [];
  /** 사람 몸 높이에 걸리는 조각들의 바닥 면적. 걸어서 통과하지 못한다. */
  readonly solids: Rect[] = [];
  readonly lit: boolean;
  private buckets: Record<Layer, Bucket> = {
    solid: { position: [], color: [] },
    glow: { position: [], color: [] },
    glass: { position: [], color: [] },
  };
  private matrix = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];

  constructor(readonly palette: Palette3D) {
    this.lit = palette.lit;
  }

  /** 안쪽 그림을 옮기고 돌려서 놓는다. */
  at(x: number, y: number, z: number, ry: number, draw: () => void, scale = 1) {
    this.stack.push(this.matrix.clone());
    this.matrix.multiply(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry),
        new THREE.Vector3(scale, scale, scale),
      ),
    );
    draw();
    this.matrix = this.stack.pop()!;
  }

  geo(geometry: THREE.BufferGeometry, local: THREE.Matrix4, color: string, layer: Layer = 'solid') {
    const m = new THREE.Matrix4().multiplyMatrices(this.matrix, local);
    const p = geometry.getAttribute('position');
    const { position, color: colors } = this.buckets[layer];
    tmpColor.set(color);
    let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.count; i++) {
      tmpVec.fromBufferAttribute(p, i).applyMatrix4(m);
      position.push(tmpVec.x, tmpVec.y, tmpVec.z);
      colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
      x0 = Math.min(x0, tmpVec.x);
      x1 = Math.max(x1, tmpVec.x);
      y0 = Math.min(y0, tmpVec.y);
      y1 = Math.max(y1, tmpVec.y);
      z0 = Math.min(z0, tmpVec.z);
      z1 = Math.max(z1, tmpVec.z);
    }
    if (y1 > 0.35 && y0 < 1.5) this.solids.push({ x0, x1, z0, z1 });
  }

  private shape(g: THREE.BufferGeometry, pos: [number, number, number], size: [number, number, number], rot: [number, number, number], color: string, layer: Layer) {
    this.geo(
      g,
      new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...size)),
      color,
      layer,
    );
  }

  /** x, z는 중심, y는 바닥 */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, layer: Layer = 'solid', rot: [number, number, number] = [0, 0, 0]) {
    this.shape(unit.box, [x, y + h / 2, z], [w, h, d], rot, color, layer);
  }

  cyl(x: number, y: number, z: number, top: number, bottom: number, h: number, color: string, seg = 10, layer: Layer = 'solid', ry = 0) {
    const r = Math.max(top, bottom);
    this.shape(tube(top, bottom, seg, false), [x, y + h / 2, z], [r, h, r], [0, ry, 0], color, layer);
  }

  /** 누운 원기둥. axis 방향으로 길이가 놓인다. */
  bar(x: number, y: number, z: number, r: number, length: number, axis: 'x' | 'z', color: string, seg = 10, layer: Layer = 'solid') {
    this.shape(tube(1, 1, seg, false), [x, y, z], [r, length, r], axis === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0], color, layer);
  }

  ball(x: number, y: number, z: number, r: number, color: string, squash: [number, number, number] = [1, 1, 1], layer: Layer = 'solid', rough = false) {
    this.shape(rough ? unit.rock : unit.ball, [x, y, z], [r * squash[0], r * squash[1], r * squash[2]], [0, 0, 0], color, layer);
  }

  /** 네모뿔대. 위아래 크기가 다른 사각 탑이나 지붕에 쓴다. */
  taper(x: number, y: number, z: number, topW: number, bottomW: number, h: number, color: string, depthRatio = 1, layer: Layer = 'solid') {
    const g = tube(topW, bottomW, 4, false);
    const r = Math.max(topW, bottomW) / Math.SQRT2;
    const local = new THREE.Matrix4()
      .makeTranslation(x, y + h / 2, z)
      .multiply(new THREE.Matrix4().makeScale(r, h, r * depthRatio))
      .multiply(new THREE.Matrix4().makeRotationY(Math.PI / 4));
    this.geo(g, local, color, layer);
  }

  /** 박공지붕. 용마루는 x축을 따라간다. */
  gable(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
    const a = w / 2;
    const b = d / 2;
    const tri = (...p: number[]) => p;
    const v = [
      ...tri(-a, 0, b, a, 0, b, a, h, 0), ...tri(-a, 0, b, a, h, 0, -a, h, 0),
      ...tri(a, 0, -b, -a, 0, -b, -a, h, 0), ...tri(a, 0, -b, -a, h, 0, a, h, 0),
      ...tri(a, 0, b, a, 0, -b, a, h, 0), ...tri(-a, 0, -b, -a, 0, b, -a, h, 0),
      ...tri(-a, 0, -b, a, 0, -b, a, 0, b), ...tri(-a, 0, -b, a, 0, b, -a, 0, b),
    ];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    this.geo(g, new THREE.Matrix4().makeTranslation(x, y, z), color);
  }

  /** 두 점을 잇는 각재. 철탑과 난간, 전깃줄에 쓴다. */
  beam(a: [number, number, number], b: [number, number, number], t: number, color: string, layer: Layer = 'solid') {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const dir = to.clone().sub(from);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.geo(unit.box, new THREE.Matrix4().compose(from.add(to).multiplyScalar(0.5), q, new THREE.Vector3(t, len, t)), color, layer);
  }

  /** 늘어진 줄 */
  wire(a: [number, number, number], b: [number, number, number], sag: number, color = '#22242c', t = 0.035) {
    let prev = a;
    for (let i = 1; i <= 6; i++) {
      const u = i / 6;
      const p: [number, number, number] = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u];
      this.beam(prev, p, t, color);
      prev = p;
    }
  }

  /** 창문. 불이 켜진 창은 빛나고 꺼진 창은 하늘빛 유리다. */
  window(x: number, y: number, z: number, w: number, h: number, on: boolean, warm = '#ffd48a') {
    this.box(x, y - 0.07, z, w + 0.16, h + 0.14, 0.08, '#3d434d');
    this.box(x, y, z + 0.03, w, h, 0.08, on && this.lit ? warm : this.lit ? '#26304d' : '#8fb7cf', on && this.lit ? 'glow' : 'solid');
    this.box(x, y, z + 0.06, 0.05, h, 0.08, '#3d434d');
  }

  lamp(x: number, y: number, z: number, color = '#ffc070', power = 1, halo = 2.6) {
    const position = new THREE.Vector3(x, y, z).applyMatrix4(this.matrix);
    this.lamps.push({ position, color, power });
    if (!this.lit || halo === 0) return;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6, fog: false }),
    );
    sprite.position.copy(position);
    sprite.scale.setScalar(halo);
    this.group.add(sprite);
  }

  lantern(x: number, y: number, z: number, r = 0.28, color = '#e8432a', lamp = true) {
    this.cyl(x, y + r * 1.25, z, r * 0.45, r * 0.45, r * 0.2, '#1c1a1e', 8);
    this.cyl(x, y - r * 1.45, z, r * 0.45, r * 0.45, r * 0.2, '#1c1a1e', 8);
    this.ball(x, y, z, r, this.lit ? '#ff5b34' : color, [1, 1.35, 1], this.lit ? 'glow' : 'solid');
    if (lamp) this.lamp(x, y, z, '#ff7a45', 0.7, r * 6);
  }

  tree(x: number, z: number, h: number, leaf: string, r = h * 0.34) {
    this.cyl(x, 0, z, h * 0.035, h * 0.06, h * 0.6, '#6b4c37', 6);
    this.ball(x, h * 0.68, z, r, leaf, [1, 0.85, 1], 'solid', true);
    this.ball(x + r * 0.62, h * 0.56, z + r * 0.3, r * 0.68, leaf, [1, 0.85, 1], 'solid', true);
    this.ball(x - r * 0.58, h * 0.6, z - r * 0.36, r * 0.7, leaf, [1, 0.85, 1], 'solid', true);
  }

  /** 글자판. 앞면은 +z를 본다. 글꼴이 늦게 실리면 다시 그린다. */
  sign(text: string, x: number, y: number, z: number, w: number, h: number, style: SignStyle = {}, ry = 0) {
    const { bg = '#c8321f', fg = '#ffffff', border, stacked = false, both = false, bright = false } = style;
    const canvas = document.createElement('canvas');
    const px = Math.min(128, 1024 / Math.max(w, h));
    canvas.width = Math.max(32, Math.round(w * px));
    canvas.height = Math.max(32, Math.round(h * px));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;

    const paint = () => {
      const g = canvas.getContext('2d')!;
      const { width: cw, height: ch } = canvas;
      g.fillStyle = bg;
      g.fillRect(0, 0, cw, ch);
      if (border) {
        g.strokeStyle = border;
        g.lineWidth = Math.max(3, Math.min(cw, ch) * 0.06);
        g.strokeRect(g.lineWidth, g.lineWidth, cw - g.lineWidth * 2, ch - g.lineWidth * 2);
      }
      g.fillStyle = fg;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const font = (size: number) => (g.font = `800 ${size}px "Pretendard Variable", "Yu Gothic", "Leelawadee UI", sans-serif`);
      if (stacked) {
        const chars = [...text];
        const cell = ch / (chars.length + 0.35);
        font(Math.min(cell * 0.86, cw * 0.78));
        chars.forEach((c, i) => g.fillText(c, cw / 2, cell * (i + 0.7)));
      } else {
        const lines = text.split('\n');
        const size = (ch * 0.62) / lines.length;
        font(size);
        const widest = Math.max(...lines.map((l) => g.measureText(l).width));
        const fit = Math.min(1, (cw * 0.88) / widest);
        font(size * fit);
        lines.forEach((l, i) => g.fillText(l, cw / 2, (ch * (i + 0.5)) / lines.length + ch * 0.02));
      }
      texture.needsUpdate = true;
    };
    paint();
    document.fonts?.load('800 40px "Pretendard Variable"', text).then(paint, () => undefined);

    const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false, color: this.lit || bright ? '#ffffff' : '#e6e6e6' });
    const geometry = new THREE.PlaneGeometry(w, h);
    const faces: [number, number][] = both ? [[ry, 0.055], [ry + Math.PI, 0.055]] : [[ry, 0.055]];
    for (const [angle, off] of faces) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.multiplyMatrices(
        this.matrix,
        new THREE.Matrix4().makeTranslation(x + Math.sin(angle) * off, y, z + Math.cos(angle) * off).multiply(new THREE.Matrix4().makeRotationY(angle)),
      );
      this.group.add(mesh);
    }
    this.box(x, y - h / 2, z, w + 0.08, h + 0.08, 0.1, '#20232b', 'solid', [0, ry, 0]);
  }

  /** 모은 조각을 메시로 굳힌다. */
  build(): THREE.Group {
    for (const layer of ['solid', 'glow', 'glass'] as const) {
      const { position, color } = this.buckets[layer];
      if (position.length === 0) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      g.computeVertexNormals();
      const material =
        layer === 'solid'
          ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 })
          : layer === 'glow'
            ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
            : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.34, depthWrite: false });
      const mesh = new THREE.Mesh(g, material);
      mesh.castShadow = layer === 'solid';
      mesh.receiveShadow = layer === 'solid';
      this.group.add(mesh);
      this.buckets[layer] = { position: [], color: [] };
    }
    return this.group;
  }
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of materials) {
      const map = (m as THREE.MeshBasicMaterial).map;
      if (map && !map.userData.shared) map.dispose();
      m.dispose();
    }
  });
}

/* ---------- 하늘과 빛 ---------- */

export interface Atmosphere {
  sun: THREE.DirectionalLight;
  /** 하늘과 그림자 범위가 카메라와 사람을 따라간다. */
  follow: (camera: THREE.Camera, focus: THREE.Vector3) => void;
}

export function addAtmosphere(scene: THREE.Scene, p: Palette3D, shadowSize = 30): Atmosphere {
  scene.fog = new THREE.Fog(p.horizon, p.fogNear, p.fogFar);
  const dir = new THREE.Vector3(...p.sunDir).normalize();
  const night = p.sunPower < 1;

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(600, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color(p.top) }, low: { value: new THREE.Color(p.horizon) }, sun: { value: new THREE.Color(p.sun) }, dir: { value: dir }, disc: { value: night ? 0.9994 : 0.9988 }, halo: { value: night ? 0.12 : 0.42 } },
      vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 top, low, sun, dir; uniform float disc, halo; varying vec3 v;
        void main(){
          vec3 d = normalize(v);
          vec3 c = mix(low, top, pow(clamp(d.y * 1.25, 0.0, 1.0), 0.62));
          float s = max(dot(d, dir), 0.0);
          c += sun * (pow(s, 220.0) * halo + pow(s, 12.0) * halo * 0.25);
          c = mix(c, sun * 1.25, smoothstep(disc, disc + 0.0003, s));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.renderOrder = -2;
  dome.frustumCulled = false;
  scene.add(dome);

  if (night) {
    const r = rng(7);
    const pts: number[] = [];
    for (let i = 0; i < 700; i++) {
      const a = r() * Math.PI * 2;
      const y = 0.08 + r() * 0.9;
      const c = Math.sqrt(1 - y * y);
      pts.push(Math.cos(a) * c * 560, y * 560, Math.sin(a) * c * 560);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#e8eeff', size: 1.7, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8, depthWrite: false }));
    dome.add(stars);
  }

  const clouds = new THREE.Group();
  const puff = new THREE.MeshBasicMaterial({ color: p.cloud, fog: false, transparent: true, opacity: night ? 0.35 : 0.9 });
  const r = rng(21);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + r() * 0.3;
    const cloud = new THREE.Group();
    for (let j = 0; j < 5; j++) {
      const m = new THREE.Mesh(unit.ball, puff);
      m.position.set((j - 2) * 15 + r() * 6, r() * 5, r() * 8);
      m.scale.set(13 + r() * 9, 6 + r() * 5 - Math.abs(j - 2) * 1.6, 10);
      cloud.add(m);
    }
    const d = 400 + r() * 90;
    cloud.position.set(Math.cos(a) * d, 95 + r() * 120, Math.sin(a) * d);
    cloud.lookAt(0, cloud.position.y, 0);
    clouds.add(cloud);
  }
  clouds.renderOrder = -1;
  scene.add(clouds);

  scene.add(new THREE.HemisphereLight(p.hemiSky, p.hemiGround, p.hemiPower));
  const sun = new THREE.DirectionalLight(p.sun, p.sunPower);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -shadowSize, right: shadowSize, top: shadowSize, bottom: -shadowSize, near: 1, far: 220 });
  scene.add(sun, sun.target);

  return {
    sun,
    follow(camera, focus) {
      dome.position.copy(camera.position);
      clouds.position.set(camera.position.x, 0, camera.position.z);
      clouds.rotation.y += 0.00004;
      // 그림자가 떨리지 않도록 1m 격자에 맞춰 옮긴다.
      sun.target.position.set(Math.round(focus.x), 0, Math.round(focus.z));
      sun.position.copy(sun.target.position).addScaledVector(dir, 100);
    },
  };
}

/** 가까운 등불에만 실제 조명을 붙인다. */
export class LampPool {
  private lights: THREE.PointLight[] = [];
  private clock = 0;

  constructor(scene: THREE.Scene, private lamps: Lamp[], lit: boolean, count = 7) {
    if (!lit) return;
    for (let i = 0; i < Math.min(count, lamps.length); i++) {
      const light = new THREE.PointLight('#ffc070', 0, 13, 1.6);
      scene.add(light);
      this.lights.push(light);
    }
  }

  update(focus: THREE.Vector3, dt: number, force = false) {
    if (this.lights.length === 0) return;
    this.clock -= dt;
    if (this.clock > 0 && !force) return;
    this.clock = 0.2;
    const near = [...this.lamps].sort((a, b) => a.position.distanceToSquared(focus) - b.position.distanceToSquared(focus));
    this.lights.forEach((light, i) => {
      const lamp = near[i];
      light.position.copy(lamp.position);
      light.color.set(lamp.color);
      light.intensity = 16 * lamp.power;
    });
  }
}
