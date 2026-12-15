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
const legShape = new THREE.CapsuleGeometry(0.095, 0.56, 4, 8);
const torsoShape = new THREE.CapsuleGeometry(0.2, 0.3, 6, 12);
const headShape = new THREE.SphereGeometry(0.175, 18, 14);
const hairShape = new THREE.SphereGeometry(0.192, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
const backHair = new THREE.CapsuleGeometry(0.13, 0.2, 4, 10);
const shoeShape = new THREE.BoxGeometry(0.15, 0.09, 0.29);
const bagShape = new THREE.BoxGeometry(0.36, 0.46, 0.19);
const pocketShape = new THREE.BoxGeometry(0.26, 0.2, 0.08);
const eyeShape = new THREE.SphereGeometry(0.02, 6, 6);
const handShape = new THREE.SphereGeometry(0.07, 8, 8);
const brimShape = new THREE.CylinderGeometry(0.3, 0.32, 0.03, 18);

/** 앞은 +z를 본다. 발바닥이 원점이다. */
export class Person {
  readonly root = new THREE.Group();
  private hips = new THREE.Group();
  private legs: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private phase = Math.random() * 6;
  private stride = 0;
  private materials = new Map<string, THREE.MeshStandardMaterial>();

  constructor(look: Look, shadow = true) {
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
      for (const x of [-0.12, 0.12]) part(new THREE.BoxGeometry(0.05, 0.42, 0.03), look.bag, x, 1.18, 0.15, this.hips);
    }
    for (const x of [-0.105, 0.105]) {
      const leg = new THREE.Group();
      leg.position.set(x, 0.82, 0);
      part(legShape, look.pants, 0, -0.38, 0, leg);
      part(shoeShape, '#23252c', 0, -0.775, 0.05, leg);
      this.hips.add(leg);
      this.legs.push(leg);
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
    this.arms[0].rotation.x = -swing * 0.85;
    this.arms[1].rotation.x = swing * 0.85;
    this.hips.position.y = Math.abs(Math.cos(this.phase)) * 0.05 * this.stride;
    this.hips.rotation.x = speed > 6.5 ? 0.13 : 0.03 * this.stride;
  }

  /** 의자에 앉은 자세 */
  sit() {
    this.legs.forEach((l) => (l.rotation.x = -1.45));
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
}

/** 길을 오가는 사람들. 여행자와 부딪히지 않게 비켜 간다. */
export class Crowd {
  readonly group = new THREE.Group();
  private walkers: Walker[] = [];

  constructor(private map: StreetMap, count: number, seed: number, tropical: boolean) {
    const r = rng(seed);
    const reach = map.half - 1.1;
    for (let i = 0; i < count; i++) {
      const person = new Person(randomLook(r, tropical));
      person.root.scale.setScalar(0.93 + r() * 0.12);
      const dir = i % 2 ? 1 : -1;
      const lane = Math.sign(dir) * (reach * (0.35 + r() * 0.6));
      const w: Walker = { person, x: lane, lane, z: 2 - r() * (map.length - 4), v: dir * (1.1 + r() * 0.7), facing: dir > 0 ? 0 : Math.PI };
      for (let k = 0; k < 20 && !canStand(map, w.x, w.z); k++) w.x *= 0.8;
      this.group.add(person.root);
      this.walkers.push(w);
    }
  }

  update(dt: number, player: THREE.Vector3) {
    const { map } = this;
    for (const w of this.walkers) {
      w.z += w.v * dt;
      if (w.z > 4) w.z = -map.length;
      if (w.z < -map.length) w.z = 4;
      let goal = w.lane;
      const dz = player.z - w.z;
      const ahead = dz * w.v > 0 ? Math.abs(dz) : 99;
      if (ahead < 3.2 && Math.abs(player.x - goal) < 1.1) goal = player.x + (goal >= player.x ? 1.25 : -1.25);
      // 앞이 막혀 있으면 길 가운데로 붙는다.
      if (!canStand(map, goal, w.z + w.v * 1.2) && w.z + w.v < 3.5 && w.z + w.v > -map.length + 0.5) goal = Math.sign(goal || 1) * Math.min(1.2, map.half * 0.4);
      const before = w.x;
      w.x += THREE.MathUtils.clamp(goal - w.x, -1, 1) * Math.min(1, dt * 2.4);
      const heading = Math.atan2((w.x - before) / Math.max(dt, 0.001), w.v);
      w.facing += Math.atan2(Math.sin(heading - w.facing), Math.cos(heading - w.facing)) * Math.min(1, dt * 6);
      w.person.root.position.set(w.x, 0, w.z);
      w.person.root.rotation.y = w.facing;
      w.person.animate(dt, Math.abs(w.v));
    }
  }
}
