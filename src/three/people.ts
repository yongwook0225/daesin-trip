import * as THREE from 'three';
import { canStand, type StreetMap } from '../utils/street';
import { rng } from './kit';

export interface Look {
  skin: string;
  hair: string;
  top: string;
  pants: string;
  bag?: string;
  longHair?: boolean;
  hat?: string;
}

export const TRAVELER: Look = { skin: '#f2c6a0', hair: '#2b211d', top: '#fbfbf8', pants: '#2d4a7c', bag: '#ffc61a' };

const SKINS = ['#f2c6a0', '#e6b187', '#c98f66', '#f5d0b0'];
const HAIRS = ['#1e1a1a', '#3a271e', '#57402e', '#9a9aa0'];
const TOPS = ['#b4503a', '#3f7f76', '#d8a03c', '#6d7299', '#e9e3d6', '#8a4a66', '#3d5a80', '#e2725b', '#f4f1ea', '#2f3542'];
const PANTS = ['#33363f', '#5b5048', '#2f3d55', '#7a6a58', '#23262d'];

const limb = new THREE.CapsuleGeometry(0.075, 0.5, 4, 8);
const thighShape = new THREE.CapsuleGeometry(0.095, 0.22, 4, 8);
const shinShape = new THREE.CapsuleGeometry(0.085, 0.24, 4, 8);
const torsoShape = new THREE.CapsuleGeometry(0.2, 0.3, 6, 12);
const headShape = new THREE.SphereGeometry(0.175, 18, 14);
const hairShape = new THREE.SphereGeometry(0.192, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
const backHair = new THREE.CapsuleGeometry(0.13, 0.2, 4, 10);
const shoeShape = new THREE.BoxGeometry(0.15, 0.09, 0.29);
const bagShape = new THREE.BoxGeometry(0.36, 0.46, 0.19);
const pocketShape = new THREE.BoxGeometry(0.26, 0.2, 0.08);
// 어깨를 감아 가슴으로 내려오는 가방끈. 몸통의 곡면을 따라간다.
const strapShape = new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3(
    [[1.34, -0.15], [1.43, -0.07], [1.455, 0.01], [1.415, 0.09], [1.32, 0.135], [1.16, 0.142], [1.0, 0.125], [0.95, 0.06]].map(([y, z]) => new THREE.Vector3(0, y, z)),
  ),
  18,
  0.026,
  6,
);
const eyeShape = new THREE.SphereGeometry(0.02, 6, 6);
const handShape = new THREE.SphereGeometry(0.07, 8, 8);
const brimShape = new THREE.CylinderGeometry(0.3, 0.32, 0.03, 18);

/** 바닥돌과 잔디판의 두께만큼 올려 신발이 묻히지 않게 한다. */
export const FLOOR = 0.03;

/** 앉았을 때 발바닥에서 엉덩이까지의 높이 */
const SEAT = 0.37;

/** 앞은 +z를 본다. 발바닥이 원점이다. */
export class Person {
  readonly root = new THREE.Group();
  private hips = new THREE.Group();
  private legs: THREE.Group[] = [];
  private knees: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private phase = Math.random() * 6;
  private stride = 0;
  private materials = new Map<string, THREE.MeshStandardMaterial>();

  constructor(look: Look, shadow = true) {
    this.root.userData.person = true;
    const part = (g: THREE.BufferGeometry, color: string, x: number, y: number, z: number, parent: THREE.Object3D) => {
      let m = this.materials.get(color);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
        this.materials.set(color, m);
      }
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadow;
      parent.add(mesh);
      return mesh;
    };

    this.root.add(this.hips);
    const torso = part(torsoShape, look.top, 0, 1.12, 0, this.hips);
    torso.scale.set(1.08, 1, 0.78);
    const pelvis = part(torsoShape, look.pants, 0, 0.87, 0, this.hips);
    pelvis.scale.set(0.98, 0.42, 0.76);
    part(headShape, look.skin, 0, 1.6, 0.01, this.hips);
    part(hairShape, look.hair, 0, 1.62, -0.015, this.hips).rotation.x = -0.32;
    if (look.longHair) part(backHair, look.hair, 0, 1.48, -0.1, this.hips);
    if (look.hat) {
      part(brimShape, look.hat, 0, 1.69, 0, this.hips);
      part(hairShape, look.hat, 0, 1.64, 0, this.hips);
    }
    part(eyeShape, '#1b1d22', -0.062, 1.61, 0.172, this.hips);
    part(eyeShape, '#1b1d22', 0.062, 1.61, 0.172, this.hips);
    if (look.bag) {
      part(bagShape, look.bag, 0, 1.16, -0.25, this.hips);
      part(pocketShape, look.bag, 0, 1.06, -0.37, this.hips);
      for (const x of [-0.12, 0.12]) part(strapShape, look.bag, x, 0, 0, this.hips);
    }
    for (const x of [-0.105, 0.105]) {
      const leg = new THREE.Group();
      leg.position.set(x, 0.82, 0);
      part(thighShape, look.pants, 0, -0.19, 0, leg);
      const knee = new THREE.Group();
      knee.position.y = -0.38;
      part(shinShape, look.pants, 0, -0.19, 0, knee);
      part(shoeShape, '#23252c', 0, -0.395, 0.05, knee);
      leg.add(knee);
      this.hips.add(leg);
      this.legs.push(leg);
      this.knees.push(knee);
    }
    for (const x of [-0.27, 0.27]) {
      const arm = new THREE.Group();
      arm.position.set(x, 1.34, 0);
      arm.rotation.z = x > 0 ? 0.12 : -0.12;
      part(limb, look.top, 0, -0.26, 0, arm);
      part(handShape, look.skin, 0, -0.58, 0, arm);
      this.hips.add(arm);
      this.arms.push(arm);
    }
  }

  /** speed는 초당 미터. 발이 미끄러져 보이지 않게 보폭에 맞춰 흔든다. */
  animate(dt: number, speed: number) {
    this.stride += (Math.min(1, speed / 3) - this.stride) * Math.min(1, dt * 10);
    this.phase += dt * (2.2 + speed * 1.75);
    const swing = Math.sin(this.phase) * this.stride * (speed > 6.5 ? 0.95 : 0.68);
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    // 앞으로 내딛는 다리는 무릎을 굽혀 든다.
    const lift = Math.cos(this.phase) * this.stride * (speed > 6.5 ? 1.15 : 0.75);
    this.knees[0].rotation.x = Math.max(0, -lift);
    this.knees[1].rotation.x = Math.max(0, lift);
    this.arms[0].rotation.x = -swing * 0.85;
    this.arms[1].rotation.x = swing * 0.85;
    this.hips.position.y = Math.abs(Math.cos(this.phase)) * 0.05 * this.stride;
    this.hips.rotation.x = speed > 6.5 ? 0.13 : 0.03 * this.stride;
  }

  /** 무릎을 굽혀 앉는다. seat는 앉는 면의 높이다. 발은 그 아래로 내려온다. */
  sit(x: number, seat: number, z: number, ry: number, size = 1) {
    this.root.position.set(x, seat - SEAT * size, z);
    this.root.rotation.y = ry;
    this.root.scale.setScalar(size);
    this.legs.forEach((l) => (l.rotation.x = -1.5));
    this.knees.forEach((l) => (l.rotation.x = 1.5));
    this.arms.forEach((a) => (a.rotation.x = -0.6));
    this.hips.position.y = -0.36;
  }

  /** 두 팔을 번쩍 든다 */
  cheer(amount: number) {
    this.arms.forEach((a, i) => {
      a.rotation.x = -Math.PI * 0.92 * amount;
      a.rotation.z = (i ? 0.12 : -0.12) * (1 + amount * 2);
    });
  }
}

export function randomLook(r: () => number, tropical: boolean): Look {
  const pick = (list: string[]) => list[Math.floor(r() * list.length)];
  return {
    skin: tropical ? SKINS[1 + Math.floor(r() * 2)] : pick(SKINS),
    hair: pick(HAIRS),
    top: pick(TOPS),
    pants: pick(PANTS),
    bag: r() < 0.3 ? pick(TOPS) : undefined,
    longHair: r() < 0.45,
    hat: tropical && r() < 0.3 ? '#d9c08c' : undefined,
  };
}

interface Walker {
  person: Person;
  x: number;
  z: number;
  lane: number;
  v: number;
  facing: number;
  stuck: number;
  goal: number;
  think: number;
}

/** 길을 오가는 사람들. 물건과 여행자, 서로를 비켜 가고 길 끝에서는 돌아선다. */
export class Crowd {
  readonly group = new THREE.Group();
  readonly walkers: Walker[] = [];

  constructor(private map: StreetMap, count: number, seed: number, tropical: boolean) {
    const r = rng(seed);
    const reach = map.half - 1.1;
    for (let i = 0; i < count; i++) {
      const person = new Person(randomLook(r, tropical));
      person.root.scale.setScalar(0.93 + r() * 0.12);
      const dir = i % 2 ? 1 : -1;
      const lane = dir * reach * (0.25 + r() * 0.7);
      const z = 2 - ((i + r() * 0.8) / count) * (map.length - 4);
      const x = this.freeX(lane, z, lane);
      if (x === null) continue;
      this.group.add(person.root);
      this.walkers.push({ person, x, z, lane, v: dir * (1.1 + r() * 0.7), facing: dir > 0 ? 0 : Math.PI, stuck: 0, goal: x, think: r() * 0.15 });
    }
  }

  /** z에서 goal에 가장 가까운 빈자리. 같은 거리라면 지금 서 있는 쪽을 고른다. */
  private freeX(goal: number, z: number, here: number): number | null {
    const { map } = this;
    for (let d = 0; d < map.half * 2; d += 0.25) {
      const near = here >= goal ? 1 : -1;
      for (const x of [goal + d * near, goal - d * near]) if (Math.abs(x) < map.half && canStand(map, x, z)) return x;
    }
    return null;
  }

  /** 지금 자리에서 옆걸음으로 닿을 수 있으면서 z에서도 비어 있는 자리 중 goal에 가장 가까운 곳 */
  private sidestep(w: Walker, goal: number, z: number): number | null {
    const { map } = this;
    let best: number | null = null;
    for (const s of [0.2, -0.2]) {
      for (let x = w.x; Math.abs(x) < map.half && canStand(map, x, w.z); x += s) {
        if (canStand(map, x, z) && (best === null || Math.abs(x - goal) < Math.abs(best - goal))) best = x;
      }
    }
    if (canStand(map, goal, z) && best !== null && Math.abs(best - goal) < 0.2) return goal;
    return best;
  }

  /** 마주 오는 사람과 여행자를 비키고, 몇 걸음 앞의 물건을 피한 자리 */
  private choose(w: Walker, player: THREE.Vector3): number {
    const { map } = this;
    const dir = Math.sign(w.v);
    let goal = w.lane;
    const dodge = (x: number, z: number, room: number) => {
      const ahead = (z - w.z) * dir;
      if (ahead > -0.5 && ahead < 3 && Math.abs(x - goal) < room) goal = x + (w.x >= x ? room : -room);
    };
    for (const o of this.walkers) if (o !== w && (o.v * w.v < 0 || Math.abs(o.v) < Math.abs(w.v))) dodge(o.x, o.z, 0.85);
    dodge(player.x, player.z, 1.15);
    // 몇 걸음 앞까지 막히지 않은 자리를 골라 미리 비켜 간다.
    for (const look of [1.8, 0.9, 0.3]) goal = this.sidestep(w, goal, THREE.MathUtils.clamp(w.z + dir * look, -map.length + 0.5, 3.5)) ?? goal;
    return goal;
  }

  update(dt: number, player: THREE.Vector3) {
    const { map } = this;
    for (const w of this.walkers) {
      const dir = Math.sign(w.v);
      if ((dir > 0 && w.z > 2.6) || (dir < 0 && w.z < -map.length + 1.4)) {
        w.v = -w.v;
        w.lane = -w.lane;
      }
      // 갈 자리는 0.15초마다 다시 고른다.
      w.think -= dt;
      if (w.think <= 0) {
        w.think = 0.15;
        w.goal = this.choose(w, player);
      }
      const { goal } = w;

      const [x0, z0] = [w.x, w.z];
      const turn = Math.abs(Math.sin((w.facing - (dir > 0 ? 0 : Math.PI)) / 2)); // 돌아서는 동안은 천천히
      const step = THREE.MathUtils.clamp((goal - w.x) * 2.2, -1.3, 1.3) * dt;
      const pace = w.v * dt * (1 - turn * 0.85);
      const free = (x: number, z: number) => canStand(map, x, z) && (Math.hypot(player.x - x, player.z - z) > 0.6 || Math.hypot(player.x - x, player.z - z) > Math.hypot(player.x - w.x, player.z - w.z));
      if (free(w.x + step, w.z)) w.x += step;
      if (free(w.x, w.z + pace)) w.z += pace;

      const [vx, vz] = [(w.x - x0) / Math.max(dt, 0.001), (w.z - z0) / Math.max(dt, 0.001)];
      const speed = Math.hypot(vx, vz);
      // 길이 막혀 나아가지 못하면 돌아선다.
      w.stuck = Math.abs(vz) < 0.1 ? w.stuck + dt : 0;
      if (w.stuck > 1.6) {
        w.stuck = 0;
        w.v = -w.v;
        w.lane = -w.lane;
      }
      const heading = speed > 0.25 && turn < 0.6 ? Math.atan2(vx, vz) : dir > 0 ? 0 : Math.PI;
      w.facing += Math.atan2(Math.sin(heading - w.facing), Math.cos(heading - w.facing)) * Math.min(1, dt * 5);
      w.person.root.position.set(w.x, FLOOR, w.z);
      w.person.root.rotation.y = w.facing;
      w.person.animate(dt, speed);
    }
  }
}
