import * as THREE from 'three';
import type { SceneId } from '../data/types';
import { CHEDIS } from '../utils/street';
import { bench, farCity, pick, shophouse, tower, tuktuk } from './buildings';
import { Kit } from './kit';
import { Person, randomLook } from './people';

export interface LandmarkContext {
  k: Kit;
  half: number;
  depth: number;
  r: () => number;
  th: boolean;
  /** 움직이는 부품. 랜드마크와 같은 좌표계에 놓인다. */
  live: THREE.Group;
  animate: ((t: number) => void)[];
}

/** 원점은 구역이 시작되는 길 한가운데, 안쪽이 -z다. */
export function drawLandmark(scene: SceneId, c: LandmarkContext) {
  DRAW[scene](c);
}

const DRAW: Record<SceneId, (c: LandmarkContext) => void> = {
  airport: airfield,
  market: arcade,
  canal,
  alley: wayside,
  shops: pocketPark,
  tsutenkaku,
  umedaSky,
  kaminarimon,
  crossing,
  skyscrapers: tocho,
  chedi: chedis,
  prang: watArun,
  chinatown: paifang,
  park: lake,
  pixelTower: mahanakhon,
};

const GREEN = (k: Kit) => (k.lit ? ['#2f6a4c', '#28594a', '#3a7350'] : ['#4f9a58', '#3f8651', '#6bab58']);

/* ---------- 일본 ---------- */

function airfield({ k, r }: LandmarkContext) {
  // 왼쪽 유리벽 너머의 활주로와 비행기
  k.box(-90, -0.1, -30, 130, 0.12, 260, '#8f979c');
  for (let z = 30; z > -130; z -= 12) k.box(-70, 0.03, z, 0.5, 0.02, 6, '#f2f2ec');
  airplane(k, -34, 0, -24, Math.PI * 0.42, '#ffc61a');
  airplane(k, -42, 0, -84, Math.PI * 0.42, '#c8321f');
  // 관제탑
  k.cyl(-100, 0, -60, 2.2, 3, 30, '#cfd6da', 12);
  k.cyl(-100, 30, -60, 5.4, 3.6, 4, k.lit ? '#ffe9b8' : '#7fa9bd', 12, k.lit ? 'glow' : 'solid');
  k.cyl(-100, 34, -60, 4.6, 5.6, 1, '#59636d', 12);
  farCity(k, r, 0, -40, 200, 330, 46, 40, (x) => x < -60);
}

export function airplane(k: Kit, x: number, y: number, z: number, ry: number, tail: string, gear = true) {
  k.at(x, y, z, ry, () => {
    k.bar(0, 3.6, 0, 1.9, 24, 'z', '#f6f8f9', 18);
    k.ball(0, 3.6, 12, 1.9, '#f6f8f9', [1, 1, 1.9]);
    k.ball(0, 3.9, -12, 1.8, '#f6f8f9', [0.9, 0.8, 3]);
    k.box(0, 4.05, 14.1, 1.7, 0.6, 1, '#26313c');
    for (const s of [-1, 1]) {
      for (let i = 0; i < 15; i++) k.box(s * 1.86, 3.8, -9 + i * 1.3, 0.1, 0.45, 0.4, k.lit ? '#ffe3a0' : '#33475a', k.lit ? 'glow' : 'solid');
      k.box(s * 8.2, 2.9, -1.6, 14, 0.28, 3.6, '#dfe5e8', 'solid', [0, s * 0.42, s * 0.07]);
      k.bar(s * 5.6, 2, 1.3, 0.95, 3.4, 'z', '#e9eef0', 14);
      k.bar(s * 5.6, 2, 3.02, 0.75, 0.1, 'z', '#20262e', 14);
      k.box(s * 3.3, 4.6, -14.6, 5.4, 0.2, 2, '#dfe5e8', 'solid', [0, s * 0.42, 0]);
      k.box(s * 1.86, 2.95, 0, 0.06, 0.28, 23, tail);
    }
    const fin = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-10.6, 0), new THREE.Vector2(-15.4, 0), new THREE.Vector2(-17.6, 5.6), new THREE.Vector2(-15.4, 5.6)]), { depth: 0.3, bevelEnabled: false });
    k.geo(fin.index ? fin.toNonIndexed() : fin, new THREE.Matrix4().makeTranslation(0.15, 4.9, 0).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)), tail);
    if (gear) landingGear(k);
  });
}

export function landingGear(k: Kit) {
  for (const [dx, dz] of [[0, 9], [-2, -1.5], [2, -1.5]]) {
    k.cyl(dx, 0.4, dz, 0.12, 0.12, 2, '#777f86', 6);
    k.bar(dx, 0.5, dz, 0.5, 0.5, 'x', '#1a1c21', 12);
  }
}

function arcade({ k, half, depth, r }: LandmarkContext) {
  const fruit = ['#d94a2e', '#f0b429', '#6fa84f', '#e8843a', '#b8345c'];
  const fish = ['#c9d3d8', '#e58f78', '#8fa6b5', '#d8c6b4'];
  // 아치 지붕
  for (let z = -1; z >= -depth; z -= 3.4) {
    for (const s of [-1, 1]) k.box(s * half, 0, z, 0.3, 6.2, 0.3, '#6c4b3a');
    let prev: [number, number, number] = [-half, 6.2, z];
    for (let i = 1; i <= 10; i++) {
      const a = Math.PI * (1 - i / 10);
      const p: [number, number, number] = [Math.cos(a) * half, 6.2 + Math.sin(a) * 2.6, z];
      k.beam(prev, p, 0.16, '#f1f3f2');
      prev = p;
    }
  }
  for (let i = 0; i < 10; i++) {
    const a = Math.PI * (1 - (i + 0.5) / 10);
    const x = Math.cos(a) * half;
    const y = 6.2 + Math.sin(a) * 2.6;
    k.box(x, y, -depth / 2, (half * Math.PI) / 10.5, 0.05, depth, i % 3 === 1 ? '#e3a53a' : '#eef4f5', 'glass', [0, 0, a - Math.PI / 2]);
  }
  k.sign('商店街', 0, 6.4, 0.1, half * 1.5, 1.5, { bg: '#b8301f', border: '#ffd27a', both: true });
  // 양쪽 가판
  for (const s of [-1, 1]) {
    for (let i = 0; i < Math.floor((depth - 2) / 3.75); i++) {
      const z = -2.8 - i * 3.75;
      const goods = (i + (s > 0 ? 1 : 0)) % 2 ? fruit : fish;
      const color = ['#2d7f6f', '#c8402e', '#28507e', '#d08a1c'][(i + (s > 0 ? 2 : 0)) % 4];
      k.at(s * half, 0, z, (-s * Math.PI) / 2, () => {
        k.box(0, 0, -1.8, 3.7, 5.6, 3.4, '#8b7059');
        k.box(0, 0.1, -0.08, 3.3, 2.7, 0.1, k.lit ? '#ffdfa4' : '#c9b48e', k.lit ? 'glow' : 'solid');
        for (let row = 0; row < 3; row++) {
          k.box(0, 0.35 + row * 0.26, 1.35 - row * 0.45, 3.3, 0.14, 0.5, '#7a5337', 'solid', [0.35, 0, 0]);
          for (let j = 0; j < 10; j++) {
            const g = goods === fish;
            k.ball(-1.45 + j * 0.32, 0.58 + row * 0.26, 1.35 - row * 0.45, 0.13, goods[(j + row * 2) % goods.length], g ? [0.8, 0.45, 1.7] : [1, 1, 1], 'solid', true);
          }
        }
        for (const x of [-1.5, 1.5]) k.box(x, 0, 1.1, 0.1, 0.5, 0.9, '#5a3d2a');
        for (let j = 0; j < 7; j++) k.box(-1.53 + j * 0.51, 2.85, 0.75, 0.51, 0.06, 1.7, j % 2 ? '#f6f1e6' : color, 'solid', [0.28, 0, 0]);
        k.sign(pick(['魚', '鮮', '果物', '漬物', '茶', '肉', '卵焼', '乾物'], r), 0, 3.9, 0.06, 2.4, 0.85, { bg: color });
        k.ball(0, 2.45, 1.0, 0.12, '#ffe2a0', [1, 1, 1], k.lit ? 'glow' : 'solid');
        k.lamp(0, 2.3, 1.2, '#ffcf8a', 0.9, 1.6);
      });
    }
  }
  for (let z = -5; z > -depth; z -= 6.8) for (const x of [-2.2, 0, 2.2]) k.lantern(x, 5.6, z, 0.3, '#e8432a', x === 0);
}

function canal({ k, half, depth, r, live, animate }: LandmarkContext) {
  const span = 190;
  const WATER = -3.4;
  const z0 = -3;
  const z1 = -depth + 3;
  const mid = (z0 + z1) / 2;
  const wide = z0 - z1 - 5;
  // 물길과 강변 산책로. 다리 밑으로 배가 지나갈 높이를 둔다.
  k.box(0, WATER, mid, (half + span) * 2, 0.1, wide, k.lit ? '#16284e' : '#3f7f88');
  for (const z of [z0 - 1.25, z1 + 1.25]) k.box(0, WATER, z, (half + span) * 2, 2, 2.5, '#a9a397');
  for (const s of [-1, 1]) {
    for (const z of [z0 - 1.25, z1 + 1.25]) {
      for (let x = half + 1; x < half + 70; x += 2.4) k.beam([s * x, -1.4, z + (z > mid ? -1.1 : 1.1)], [s * x, -0.6, z + (z > mid ? -1.1 : 1.1)], 0.06, '#ced4d6');
      k.beam([s * half, -0.6, z + (z > mid ? -1.1 : 1.1)], [s * (half + span), -0.6, z + (z > mid ? -1.1 : 1.1)], 0.07, '#ced4d6');
    }
    // 다리 난간
    k.box(s * (half - 0.12), 0, mid, 0.24, 0.25, depth - 4, '#8d9499');
    for (let z = z0; z >= z1; z -= 0.7) k.beam([s * (half - 0.12), 0.2, z], [s * (half - 0.12), 1.1, z], 0.05, '#e9edee');
    k.box(s * (half - 0.12), 1.08, mid, 0.16, 0.1, depth - 5.6, '#e9edee');
    for (const z of [z0, z1]) {
      k.box(s * (half - 0.15), 0, z, 0.6, 2.3, 0.6, '#c9c2b4');
      k.ball(s * (half - 0.15), 2.6, z, 0.34, '#fff0cc', [1, 1, 1], k.lit ? 'glow' : 'solid');
      k.lamp(s * (half - 0.15), 2.6, z, '#ffe2ae', 1, 3);
    }
  }
  k.box(0, -0.5, mid, half * 2, 0.5, depth - 4, '#b5afa2');
  for (let z = z0 - 0.5; z > z1; z -= 1.6) k.box(0, 0.01, z, half * 2 - 0.6, 0.02, 0.08, '#938d81');

  // 물에 비친 네온
  if (k.lit) {
    for (let i = 0; i < 60; i++) {
      const s = r() < 0.5 ? -1 : 1;
      k.box(s * (half + 2 + r() * 40), WATER + 0.11, mid + (r() - 0.5) * wide * 0.8, 0.5 + r() * 2.4, 0.01, 0.1, pick(['#ff5a6a', '#49b7ff', '#ffd45a', '#8cff9a', '#ff9ad5'], r), 'glow');
    }
  }

  // 양쪽 강변의 네온 빌딩. 정면이 물을 본다.
  const neon = ['たこ焼', '串カツ', 'かに', '餃子', '元祖', 'お好み焼', 'ホルモン', '金龍', '居酒屋', 'カラオケ'];
  for (const s of [-1, 1]) {
    for (const far of [true, false]) {
      for (let i = 0; i < 9; i++) {
        const w = 9 + r() * 3;
        const x = s * (half + 7 + i * 12);
        const d = i < 2 ? 3 : 8; // 거리 쪽 건물은 얕게 지어 골목길과 겹치지 않게 한다.
        const h = 13 + r() * 12;
        k.at(x, -1.4, far ? z1 : z0, far ? 0 : Math.PI, () => {
          const wall = pick(['#59636d', '#7b6f66', '#4f5a73', '#8a8f94', '#6b5560'], r);
          k.box(0, 0, -d / 2, w, h, d, wall);
          if (i > 4) {
            for (let y = 3; y < h - 2; y += 3) k.box(0, y, 0.03, w - 2, 1.4, 0.1, k.lit ? '#ffd796' : '#8aa5b2', k.lit && r() < 0.6 ? 'glow' : 'solid');
            return;
          }
          k.box(0, 0, 0.03, w - 1, 2.6, 0.1, k.lit ? '#ffd796' : '#9fb1b8', k.lit ? 'glow' : 'solid');
          const runner = far && s === -1 && i === 0;
          if (runner) return;
          let y = 4.4;
          while (y < h - 1.6) {
            const tall = r() < 0.35 && y + 5 < h;
            const word = pick(neon, r);
            const color = pick(['#c8321f', '#1a5fa8', '#e08a12', '#1f7f55', '#7c2f9c', '#d42a68', '#15181f'], r);
            if (tall) {
              k.sign(word, -w * 0.28, y + 2, 0.2, 1.5, 4.6, { bg: color, stacked: true });
              k.sign(pick(neon, r), w * 0.16, y + 2, 0.2, w * 0.5, 4.2, { bg: pick(['#f2c230', '#f4efe4', '#1f2a44'], r), fg: '#c8321f' });
              y += 5.6;
            } else {
              k.sign(word, 0, y + 0.8, 0.2, w * 0.82, 2, { bg: color });
              y += 2.6;
            }
          }
          k.lamp(0, 4, 3, pick(['#ff6a5a', '#6ab8ff', '#ffc15a'], r), 1, 0);
        });
      }
    }
  }

  // 두 팔 벌린 달리기 선수 간판
  k.at(-half - 7, -1.4, z1, 0, () => {
    const g = k.lit ? 'glow' : 'solid';
    k.box(0, 5, 0.1, 8.6, 11.4, 0.3, '#f4f6f7');
    k.box(0, 8.6, 0.2, 8, 7.4, 0.2, '#2c7fd1', g);
    k.box(0, 5.3, 0.2, 8, 3.4, 0.2, '#d9603a', g);
    for (const x of [-2.4, -0.8, 0.8, 2.4]) k.beam([x * 1.6, 5.3, 0.34], [x * 0.4, 8.7, 0.34], 0.08, '#f7e6d8', g);
    const body = (a: [number, number], b: [number, number], t: number, color: string) => k.beam([a[0], a[1], 0.5], [b[0], b[1], 0.5], t, color, g);
    k.ball(0, 13.6, 0.5, 0.62, '#f2c6a0', [1, 1.1, 0.5], g);
    k.ball(0, 14.0, 0.42, 0.62, '#2b211d', [1, 0.7, 0.5], g);
    body([0, 12.8], [0, 10.4], 1.15, '#ffffff');
    body([0.4, 12.5], [2.3, 14.6], 0.46, '#f2c6a0');
    body([-0.4, 12.5], [-2.3, 14.6], 0.46, '#f2c6a0');
    body([0, 10.5], [0, 9.8], 1.1, '#2a3f8f');
    body([0.25, 10], [1.1, 8.4], 0.52, '#f2c6a0');
    body([1.1, 8.4], [0.5, 6.7], 0.44, '#f2c6a0');
    body([-0.25, 10], [-0.9, 8.5], 0.52, '#f2c6a0');
    body([-0.9, 8.5], [-2.3, 8.2], 0.44, '#f2c6a0');
    k.lamp(0, 9, 4, '#9fc8ff', 1.4, 0);
  });

  // 움직이는 게 간판
  const crab = new Kit(k.palette);
  crab.ball(0, 0, 0, 1.7, '#d8392a', [1.35, 0.85, 0.5]);
  for (const s of [-1, 1]) {
    crab.ball(s * 0.5, 1.5, 0.3, 0.2, '#1b1d22');
    for (let i = 0; i < 4; i++) {
      crab.beam([s * 1.8, -0.2 - i * 0.35, 0], [s * 3.3, 0.4 - i * 0.6, 0], 0.28, '#c42f22');
      crab.beam([s * 3.3, 0.4 - i * 0.6, 0], [s * 3.9, -1 - i * 0.5, 0], 0.22, '#c42f22');
    }
    crab.beam([s * 1.6, 0.7, 0], [s * 2.8, 2, 0], 0.36, '#d8392a');
    crab.ball(s * 3, 2.5, 0, 0.7, '#e2503c', [0.8, 1.2, 0.5]);
  }
  const crabGroup = crab.build();
  crabGroup.position.set(half + 7, 6.4, z1 + 1.2);
  live.add(crabGroup);
  animate.push((t) => {
    crabGroup.rotation.z = Math.sin(t * 1.4) * 0.07;
    crabGroup.position.y = 6.4 + Math.sin(t * 2.8) * 0.08;
  });

  // 유람선
  const boat = new Kit(k.palette);
  boat.box(0, 0, 0, 7, 0.8, 2.6, '#e8b92e');
  boat.box(0, 0.8, 0, 6.2, 0.1, 2.2, '#7a5337');
  for (let i = 0; i < 5; i++) boat.box(-2.4 + i * 1.2, 0.9, 0, 0.5, 0.4, 1.8, '#c8402e');
  const boatGroup = boat.build();
  for (let i = 0; i < 4; i++) {
    const p = new Person(randomLook(r, false));
    p.sit(-2.35 + i * 1.2, 1.3, i % 2 ? 0.45 : -0.45, Math.PI / 2);
    boatGroup.add(p.root);
  }
  live.add(boatGroup);
  animate.push((t) => boatGroup.position.set(((t * 2.2 + 85) % 200) - 100, WATER + 0.02 + Math.sin(t * 1.5) * 0.04, mid + 1.4));
}

/** 골목 안쪽의 작은 사당과 벽화 */
function wayside({ k, half, depth, r, th }: LandmarkContext) {
  const x = -half;
  k.box(x - 2.6, 0.01, -depth / 2, 5, 0.04, depth - 0.4, '#8b8781');
  k.box(x - 5.2, 0, -depth / 2, 0.3, 4.2, depth, th ? '#d9b48a' : '#5d4a3e');
  for (const z of [0, -depth]) k.box(x - 2.7, 0, z, 5.2, 3.6, 0.3, th ? '#c98f6c' : '#6d4a36');
  if (th) {
    // 강변 동네의 벽화와 영혼의 집
    const g = k.lit ? '#f0c94a' : '#f0b429';
    k.ball(x - 5, 2.4, -2.2, 1.2, '#2f8f86', [0.06, 1, 1]);
    k.ball(x - 5, 1.8, -5.6, 1.4, '#d8583a', [0.06, 1, 1]);
    k.ball(x - 4.98, 2.9, -5.2, 0.6, g, [0.06, 1, 1]);
    k.cyl(x - 3.7, 0, -4, 0.12, 0.2, 1.5, '#f4efe4', 8);
    k.box(x - 3.7, 1.5, -4, 1.3, 0.14, 1.3, g);
    k.box(x - 3.7, 1.64, -4, 0.7, 0.7, 0.7, '#c8321f');
    k.gable(x - 3.7, 2.34, -4, 1.2, 0.8, 1.2, g);
    k.cyl(x - 3.7, 3, -4, 0.01, 0.07, 0.7, g, 6);
  } else {
    // 이끼 낀 물 뿌리는 부동명왕
    const moss = k.lit ? '#3d7a52' : '#57935a';
    k.box(x - 3.7, 0, -4, 2.2, 0.7, 2.4, '#77746e');
    k.box(x - 3.8, 0.7, -4, 1.4, 0.4, 1.5, moss);
    k.ball(x - 3.8, 1.7, -4, 0.62, moss, [0.8, 1.15, 1], 'solid', true);
    k.ball(x - 3.75, 2.55, -4, 0.34, moss, [1, 1.1, 1], 'solid', true);
    k.box(x - 4.3, 1.1, -4, 0.15, 2.4, 1.7, '#6b675f');
    k.box(x - 2.5, 0, -5.5, 0.8, 0.7, 0.8, '#8d8a83');
    k.box(x - 2.5, 0.68, -5.5, 0.6, 0.04, 0.6, '#5f9fb0');
    for (const dz of [-1, 1]) k.box(x - 2.4, 0, -4 + dz * 1.5, 0.16, 3, 0.16, '#3c2a20');
    k.gable(x - 3.6, 3, -4, 3.2, 1, 4, '#454a54');
  }
  for (let i = 0; i < 5; i++) k.lantern(x - 0.8 - i * 0.85, 2.9, -0.5, 0.22, '#e8432a', i === 2);
  for (let i = 0; i < 5; i++) k.lantern(x - 0.8 - i * 0.85, 2.9, -depth + 0.5, 0.22, '#e8432a', i === 2);
  k.lamp(x - 2, 2.2, -4, '#ffb066', 1.2, 3);
  if (r() < 2) k.ball(x - 0.9, 0.32, -6.6, 0.16, '#e0a24a', [1, 0.85, 1.7]); // 낮잠 자는 고양이
  k.ball(x - 0.9, 0.46, -6.32, 0.11, '#e0a24a');
}

function pocketPark({ k, half, depth, r, th }: LandmarkContext) {
  const x = -half;
  k.box(x - 6, 0.01, -depth / 2, 12, 0.05, depth, '#c9c0b0');
  // 계단식 앉는 자리
  for (let i = 0; i < 4; i++) k.box(x - 8.5 - i * 0.9, 0, -8, 7 - i * 1.8, 0.42 * (i + 1), 8 - i * 0.6, i % 2 ? '#b5aa97' : '#a69b88');
  const leaves = GREEN(k);
  k.tree(x - 3.6, -4.3, 6, leaves[0]);
  k.tree(x - 3.6, -11.7, 6.4, leaves[1]);
  k.tree(x - 10.5, -14.5, 6, leaves[2]);
  bench(k, x - 2.4, -8, Math.PI / 2);
  // 뒤편 벽화 건물
  k.box(x - 15.5, 0, -8, 6, 11, depth, '#d8cdbb');
  const paint = ['#e2725b', '#2f8f86', '#f0b429', '#3d5a80', '#f4efe4'];
  for (let i = 0; i < 9; i++) k.ball(x - 12.45, 3 + r() * 5.5, -2 - r() * 12, 0.9 + r() * 1.3, paint[i % 5], [0.05, 1, 1]);
  for (const z of [0.4, -depth - 0.4]) k.at(x - 6.5, 0, z, z > 0 ? Math.PI : 0, () => shophouse(k, 11, r, th, 3));
  for (const z of [-1, -depth + 1]) {
    k.cyl(x - 0.7, 0, z, 0.06, 0.09, 4, '#3b414b', 8);
    k.ball(x - 0.7, 4.1, z, 0.28, '#fff0cc', [1, 1, 1], k.lit ? 'glow' : 'solid');
    k.lamp(x - 0.7, 4.1, z, '#ffe0aa', 1, 3);
  }
}

function tsutenkaku({ k, depth, r }: LandmarkContext) {
  plaza(k, depth, '#b7b0a3');
  const z = -depth + 4;
  const steel = k.lit ? '#8a93a8' : '#b9c2c8';
  const lattice = (y0: number, y1: number, w0: number, w1: number, steps: number, t: number) => {
    for (let i = 0; i < steps; i++) {
      const [a, b] = [i / steps, (i + 1) / steps];
      const [ya, yb] = [y0 + (y1 - y0) * a, y0 + (y1 - y0) * b];
      const [wa, wb] = [(w0 + (w1 - w0) * a) / 2, (w0 + (w1 - w0) * b) / 2];
      const corner = (w: number, n: number): [number, number] => [[-w, w], [w, w], [w, -w], [-w, -w]][n % 4] as [number, number];
      for (let n = 0; n < 4; n++) {
        const [x1, z1] = corner(wa, n);
        const [x2, z2] = corner(wb, n);
        const [x3, z3] = corner(wa, n + 1);
        const [x4, z4] = corner(wb, n + 1);
        k.beam([x1, ya, z + z1], [x2, yb, z + z2], t, steel);
        k.beam([x1, ya, z + z1], [x4, yb, z + z4], t * 0.55, steel);
        k.beam([x3, ya, z + z3], [x2, yb, z + z2], t * 0.55, steel);
        k.beam([x2, yb, z + z2], [x4, yb, z + z4], t * 0.7, steel);
      }
    }
  };
  // 사람이 지나다니는 아치 다리
  lattice(0, 12, 15, 9, 3, 0.7);
  k.box(0, 12, z, 11, 3.2, 11, '#d9dddf');
  for (const [dx, dz, ry] of [[0, 5.55, 0], [0, -5.55, Math.PI], [5.55, 0, Math.PI / 2], [-5.55, 0, -Math.PI / 2]]) {
    k.box(dx, 12.8, z + dz, ry % Math.PI === 0 ? 10 : 0.1, 1.5, ry % Math.PI === 0 ? 0.1 : 10, k.lit ? '#ffe2a0' : '#6f93a6', k.lit ? 'glow' : 'solid');
  }
  lattice(15.2, 34, 7, 5, 6, 0.45);
  k.box(0, 15.2, z, 3.6, 19, 3.6, '#5d6877');
  k.sign('通天閣', 0, 24.6, z + 3.4, 3.2, 14, { bg: '#1c3f8f', stacked: true, border: '#9fd0ff', bright: true });
  for (const s of [-1, 1]) k.box(s * 2.1, 17, z + 3.4, 0.22, 15.4, 0.22, k.lit ? '#ff5a78' : '#d8465e', k.lit ? 'glow' : 'solid');
  // 전망대
  k.cyl(0, 34, z, 5.2, 3.6, 2, '#e6e9ea', 8);
  k.cyl(0, 36, z, 5.4, 5.4, 2.2, k.lit ? '#ffdf9a' : '#5f8aa0', 8, k.lit ? 'glow' : 'solid');
  k.cyl(0, 38.2, z, 4, 5.8, 1.2, '#f0b429', 8);
  k.cyl(0, 39.4, z, 2.6, 3, 2.4, '#e6e9ea', 8);
  k.cyl(0, 41.8, z, 1.2, 2.8, 1.8, '#c8402e', 8);
  k.cyl(0, 43.6, z, 0.12, 0.3, 8, steel, 6);
  k.lamp(0, 30, z + 7, '#6fa8ff', 1, 12);
  k.lamp(0, 37, z, '#ffd58a', 1, 16);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.at(s * 17, 0, -5 - i * 9.5, (-s * Math.PI) / 2, () => shophouse(k, 9, r, false, 3));
}

function umedaSky({ k, depth, r }: LandmarkContext) {
  plaza(k, depth, '#c2c5c2');
  const z = -depth + 12;
  const glass = k.lit ? '#24406e' : '#86b4cf';
  const H = 62;
  for (const s of [-1, 1]) {
    k.box(s * 13, 0, z, 12, H, 13, glass);
    for (let y = 3; y < H; y += 3) {
      k.box(s * 13, y, z, 12.3, 0.35, 13.3, '#e3e8ea');
      for (let c = 0; c < 6; c++) if (r() < k.palette.windowRate) k.box(s * 13 - 4.6 + c * 1.85, y + 0.5, z + 6.55, 1.4, 2, 0.1, k.lit ? '#ffe2a4' : '#c9e2ec', k.lit ? 'glow' : 'solid');
    }
    k.box(s * 19.2, 0, z, 0.8, H, 13.6, '#d5dade');
    k.box(s * 6.9, 0, z, 0.8, H, 13.6, '#d5dade');
  }
  // 두 건물을 잇는 공중정원과 둥근 구멍
  const ring = new THREE.Shape();
  ring.moveTo(-20, -8).lineTo(20, -8).lineTo(20, 8).lineTo(-20, 8).closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, 5.6, 0, Math.PI * 2, true);
  ring.holes.push(hole);
  const slab = new THREE.ExtrudeGeometry(ring, { depth: 5, bevelEnabled: false, curveSegments: 28 });
  k.geo(slab.index ? slab.toNonIndexed() : slab, new THREE.Matrix4().makeTranslation(0, H, z).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)), '#dfe5e8');
  const rim = new THREE.TorusGeometry(5.7, 0.35, 8, 40).toNonIndexed();
  for (const y of [H, H + 5]) k.geo(rim, new THREE.Matrix4().makeTranslation(0, y, z).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), k.lit ? '#a9dcff' : '#f4f6f7', k.lit ? 'glow' : 'solid');
  k.box(0, H + 1.4, z + 8.05, 39, 1.5, 0.1, k.lit ? '#ffe6b0' : '#5f8aa0', k.lit ? 'glow' : 'solid');
  // 허공을 가로지르는 에스컬레이터
  k.beam([-7, 44, z - 2], [6, H, z - 2], 1.6, '#c7d0d5');
  k.beam([7, 44, z + 2], [-6, H, z + 2], 1.6, '#c7d0d5');
  k.box(0, 30, z, 14, 2, 3, '#c7d0d5');
  k.lamp(0, H + 2, z + 9, '#bfe3ff', 1, 22);
  // 앞마당
  const leaves = GREEN(k);
  for (let i = 0; i < 10; i++) k.tree((i % 2 ? 1 : -1) * (10 + r() * 14), -4 - i * 2.4, 4.5 + r() * 2.5, leaves[i % 3]);
  k.box(0, 0.02, -14, 10, 0.06, 14, k.lit ? '#2b5a48' : '#78b565');
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.at(s * 34, 0, -6 - i * 20, (-s * Math.PI) / 2, () => tower(k, 17, r, 34 + i * 12));
}

function kaminarimon({ k, half, depth, r, live, animate }: LandmarkContext) {
  const red = k.lit ? '#c23a24' : '#cf3d27';
  const z = -4.5;
  // 문 기둥과 신장을 모신 칸
  for (const s of [-1, 1]) {
    k.box(s * ((half + 3.1) / 2), 0, z, half - 3.1, 0.5, 5, '#8f8a80');
    for (const x of [3.4, half - 0.3]) for (const dz of [-2, 2]) k.cyl(s * x, 0.4, z + dz, 0.3, 0.34, 5.4, red, 12);
    k.box(s * ((half + 3.1) / 2), 0.5, z, half - 4, 4.6, 3.6, '#5c2019');
    k.box(s * ((half + 3.1) / 2), 0.9, z + 1.85, half - 4.6, 3.6, 0.1, k.lit ? '#e8963f' : '#3a1a14', k.lit ? 'glow' : 'solid');
    for (let x = 4; x < half - 0.6; x += 0.35) k.box(s * x, 0.6, z + 1.98, 0.08, 4.3, 0.08, '#8c2a1c');
    k.box(s * ((half + 3.1) / 2), 1.4, z + 1.2, 1.2, 2.4, 0.7, s > 0 ? '#3f8f6a' : '#b7582f');
  }
  // 들보와 지붕
  k.box(0, 5.4, z, half * 2 + 1.4, 0.7, 5.2, red);
  for (let x = -half; x <= half; x += 1.1) k.box(x, 6.1, z, 0.5, 0.5, 5.8, '#e8c15a');
  k.box(0, 6.6, z, half * 2 + 2.2, 0.35, 6.6, '#8c2a1c');
  k.gable(0, 6.95, z, half * 2 + 4.4, 3.6, 9.6, '#4a525c');
  k.box(0, 10.4, z, half * 2 + 4.6, 0.5, 0.7, '#343a43');
  for (const s of [-1, 1]) k.box(s * (half + 2.1), 10.5, z, 0.5, 1.2, 0.9, '#343a43');
  // 커다란 붉은 등
  const lantern = new Kit(k.palette);
  lantern.cyl(0, -1.5, 0, 1.35, 1.35, 3, k.lit ? '#f0452a' : '#d63a24', 20, k.lit ? 'glow' : 'solid');
  lantern.cyl(0, 1.5, 0, 0.95, 1.35, 0.4, '#1c1a1e', 20);
  lantern.cyl(0, -1.9, 0, 1.35, 0.95, 0.4, '#1c1a1e', 20);
  for (let y = -1.2; y < 1.5; y += 0.4) lantern.cyl(0, y, 0, 1.38, 1.38, 0.04, '#8c1f12', 20);
  lantern.sign('雷門', 0, 0, 1.33, 1.5, 2.6, { bg: k.lit ? '#f0452a' : '#d63a24', fg: '#14110f', stacked: true });
  const lanternGroup = lantern.build();
  lanternGroup.position.set(0, 4.35, z + 0.4);
  live.add(lanternGroup);
  animate.push((t) => (lanternGroup.rotation.x = Math.sin(t * 0.9) * 0.018));
  k.lamp(0, 3.6, z + 2.4, '#ff6a40', 1.8, 7);

  // 왼편 오층탑과 길 끝의 본당은 거리 너머로 보인다
  pagoda(k, -26, -depth - 40, 1);
  k.at(0, 0, -depth - 66, 0, () => {
    k.box(0, 0, -7, 30, 1.6, 16, '#a8a196');
    for (let i = 0; i < 4; i++) k.box(0, 0, 1.6 + i * 0.5, 12, 1.6 - i * 0.4, 0.5, '#bdb6aa');
    k.box(0, 1.6, -7, 25, 6.4, 12, red);
    for (let x = -12; x <= 12; x += 3.4) k.cyl(x, 1.6, -0.6, 0.34, 0.38, 6.4, '#b5301e', 10);
    k.box(0, 2, -0.9, 22, 4.8, 0.1, k.lit ? '#ffb45a' : '#4d1c15', k.lit ? 'glow' : 'solid');
    k.box(0, 8, -7, 30, 0.6, 17, '#e8c15a');
    k.gable(0, 8.6, -7, 34, 9, 21, '#59636f');
    k.box(0, 17.2, -7, 34.4, 0.8, 1, '#3d454f');
    k.lamp(0, 5, 3, '#ff9a50', 2, 16);
  });
  for (let i = 0; i < 12; i++) k.tree((i % 2 ? 1 : -1) * (17 + r() * 10), -depth - 22 - i * 4, 7 + r() * 3, GREEN(k)[i % 3]);
}

function pagoda(k: Kit, x: number, z: number, s: number) {
  k.at(x, 0, z, 0, () => {
    k.box(0, 0, 0, 12, 2, 12, '#a8a196');
    for (let i = 0; i < 5; i++) {
      const w = 8.4 - i * 1.05;
      const y = 2 + i * 4.6;
      k.box(0, y, 0, w, 3.2, w, '#c23a24');
      k.box(0, y + 0.7, 0, w * 0.5, 1.8, w + 0.12, k.lit ? '#ffcf7a' : '#5c2019', k.lit ? 'glow' : 'solid');
      k.box(0, y + 0.1, 0, w + 1.2, 0.14, w + 1.2, '#e8c15a');
      k.taper(0, y + 3.2, 0, w * 0.75, w + 4.6, 1.5, '#434b56');
    }
    k.cyl(0, 25, 0, 0.1, 0.3, 8, '#d9a441', 6);
    for (let i = 0; i < 6; i++) k.cyl(0, 26 + i * 0.9, 0, 0.6 - i * 0.06, 0.6 - i * 0.06, 0.14, '#d9a441', 10);
    k.lamp(0, 14, 7, '#ff9a50', 1, 18);
  }, s);
}

function crossing({ k, half, depth, r }: LandmarkContext) {
  const mid = -depth / 2;
  const reach = half + 11;
  k.box(0, 0.005, mid, 150, 0.02, depth - 8, '#474c56');
  k.box(0, 0.006, mid, half * 2 + 0.4, 0.02, depth, '#474c56');
  const stripe = (x: number, z: number, w: number, d: number, ry = 0) => k.box(x, 0.03, z, w, 0.012, d, '#eef0ee', 'solid', [0, ry, 0]);
  for (let x = -half + 0.6; x < half; x += 1.1) {
    stripe(x, -2.4, 0.6, 3.6);
    stripe(x, -depth + 2.4, 0.6, 3.6);
  }
  for (let z = -5.2; z > -depth + 5; z -= 1.1) for (const s of [-1, 1]) stripe(s * (half + 2.4), z, 3.6, 0.6);
  // 대각선 횡단보도
  const len = Math.hypot(half * 2, depth - 8);
  const angle = Math.atan2(half * 2, depth - 8);
  for (let i = -8; i <= 8; i++) {
    const t = (i / 8) * (len / 2 - 1.4);
    stripe(Math.sin(angle) * t, mid + Math.cos(angle) * t, 3.4, 0.6, angle);
    if (Math.abs(i) > 2) stripe(-Math.sin(angle) * t, mid + Math.cos(angle) * t, 3.4, 0.6, -angle);
  }
  // 네 모퉁이의 전광판 빌딩
  const ads = [['新曲', 'デビュー'], ['SALE', '最大半額'], ['映画', '公開中'], ['渋谷', 'へようこそ']];
  let n = 0;
  for (const sx of [-1, 1]) {
    for (const sz of [0, 1]) {
      const x = sx * (reach + 9);
      const z = sz ? -depth - 9 : 9;
      const face = sz ? 0 : Math.PI;
      const h = 24 + r() * 12;
      if (sx === -1 && sz === 1) {
        // 은색 원통 백화점
        k.cyl(x + 4, 0, z - 2, 7, 7, 34, k.lit ? '#8f9ab5' : '#d6dde1', 24);
        for (let y = 4; y < 33; y += 3) k.cyl(x + 4, y, z - 2, 7.12, 7.12, 0.25, '#9aa4ab', 24);
        k.sign('109', x + 4.6, 26, z + 5.3, 6, 4.4, { bg: '#f4f6f7', fg: '#d8302a', bright: true });
        k.lamp(x + 4, 24, z + 8, '#ffd9d0', 1, 14);
        continue;
      }
      k.box(x, 0, z, 20, h, 18, pick(['#6b7480', '#8d949b', '#565f74'], r));
      k.at(x, 0, z + (sz ? 9 : -9), face, () => {
        const [a, b] = ads[n++ % ads.length];
        k.sign(`${a}\n${b}`, -1, 13, 0.2, 12, 8, { bg: pick(['#d42a68', '#1a5fa8', '#e08a12', '#5a2fa0'], r), bright: true });
        k.box(8, 5, 0.1, 2, h - 8, 0.4, k.lit ? '#ff6f9e' : '#c94f7c', k.lit ? 'glow' : 'solid');
        k.box(0, 0.2, 0.05, 18, 3.6, 0.1, k.lit ? '#ffe2ae' : '#a6bcc6', k.lit ? 'glow' : 'solid');
        k.lamp(0, 9, 7, '#ff9ac0', 1.6, 0);
        k.lamp(0, 3, 3, '#ffe0b0', 1, 0);
      });
      for (let y = 4; y < h - 2; y += 3.2) k.box(x - sx * 10.05, y, z, 0.1, 1.8, 15, k.lit ? '#ffdf9e' : '#8fb0c2', k.lit && r() < 0.7 ? 'glow' : 'solid');
    }
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (const zz of [5, -depth - 5]) k.at(s * (reach + 26 + i * 15), 0, zz, zz > 0 ? Math.PI : 0, () => tower(k, 14, r, 22 + r() * 16));
  // 신호등
  for (const sx of [-1, 1]) for (const z of [-1, -depth + 1]) {
    k.cyl(sx * (half - 0.4), 0, z, 0.06, 0.08, 4.4, '#59616b', 8);
    k.box(sx * (half - 0.4), 3.6, z, 0.5, 1, 0.3, '#22262e');
    k.box(sx * (half - 0.4), 3.72, z + 0.16, 0.3, 0.3, 0.04, '#3fd08a', 'glow');
  }
}

function tocho({ k, depth, r }: LandmarkContext) {
  plaza(k, depth, '#bdbcb6');
  const z = -depth + 14;
  const stone = k.lit ? '#6e7690' : '#c4c5c3';
  const dark = k.lit ? '#2a3350' : '#6f7d8a';
  const grid = (x: number, y0: number, w: number, h: number, d: number) => {
    k.box(x, y0, z, w, h, d, stone);
    const cols = Math.round(w / 1.5);
    for (let y = y0 + 1; y < y0 + h - 1.5; y += 2.4) {
      for (let c = 0; c < cols; c++) {
        const on = r() < k.palette.windowRate * 0.9;
        k.box(x - w / 2 + (w / cols) * (c + 0.5), y, z + d / 2, w / cols - 0.5, 1.5, 0.12, on && k.lit ? '#ffe0a0' : dark, on && k.lit ? 'glow' : 'solid');
      }
    }
  };
  grid(0, 0, 38, 34, 14);
  for (const s of [-1, 1]) {
    grid(s * 12.5, 34, 13, 26, 13);
    k.at(0, 0, 0, 0, () => {
      k.taper(s * 12.5, 60, z, 11, 13, 2, stone);
      k.box(s * 12.5, 62, z, 8.6, 9, 8.6, stone);
      for (let y = 63; y < 70; y += 2.2) k.box(s * 12.5, y, z + 4.35, 6.6, 1.3, 0.12, k.lit ? '#ffe9bd' : dark, k.lit ? 'glow' : 'solid');
      k.cyl(s * 12.5, 71, z, 0.1, 0.4, 10, '#8b929c', 6);
    });
    k.lamp(s * 12.5, 66, z + 8, '#cfe0ff', 1, 18);
  }
  k.box(0, 34, z, 12, 3, 13, stone);
  for (let x = -17; x <= 17; x += 3.4) k.box(x, 0, z + 7.6, 1, 8, 1, stone);
  k.box(0, 8, z + 7.8, 38, 1.2, 2.4, stone);
  k.box(0, 0.2, z + 7.1, 34, 7.4, 0.1, k.lit ? '#ffdfa6' : '#8ba4b3', k.lit ? 'glow' : 'solid');
  const leaves = GREEN(k);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.tree(s * (11 + (i % 2) * 5), -5 - i * 5, 6 + r() * 2, leaves[i % 3]);
  for (const s of [-1, 1]) {
    k.at(s * 34, 0, -12, (-s * Math.PI) / 2, () => tower(k, 18, r, 52));
    k.at(s * 36, 0, -34, (-s * Math.PI) / 2, () => tower(k, 18, r, 64));
  }
}

/* ---------- 태국 ---------- */

const GOLD = '#e2ac3a';

/** 채색 자기 조각으로 덮인 왓 포의 대탑 */
function chedis({ k, half, depth, r }: LandmarkContext) {
  const glaze = [['#2f7f68', '#f0c34a'], ['#f3efe2', '#4f8f6a'], ['#e0a52e', '#b5482e'], ['#2c4f96', '#e8dcc0']];
  const x0 = -half;
  k.box(x0 - 14, 0.01, -depth / 2, 28, 0.05, depth, '#d8cfbd');
  for (let i = 0; i < 9; i++) k.box(x0 - 14, 0.04, -i * 4, 28, 0.02, 0.08, '#b9ae9a');
  CHEDIS.forEach((c, i) => {
    const [main, trim] = glaze[i];
    k.at(x0 + c.x, 0, c.z, 0, () => {
      k.box(0, 0, 0, 7.2, 0.8, 7.2, '#f2ecdf');
      for (let s = 0; s < 5; s++) {
        const w = 6.2 - s * 0.75;
        k.box(0, 0.8 + s * 0.75, 0, w, 0.62, w, main);
        k.box(0, 1.42 + s * 0.75, 0, w + 0.22, 0.14, w + 0.22, trim);
        for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.box(dx * w * 0.42, 0.8 + s * 0.75, dz * w * 0.42, w * 0.26, 0.62, w * 0.26, trim);
      }
      k.cyl(0, 4.6, 0, 1.15, 2.1, 2.4, main, 14);
      for (let s = 0; s < 6; s++) k.cyl(0, 4.8 + s * 0.4, 0, 2.06 - s * 0.16, 2.08 - s * 0.16, 0.12, trim, 14);
      k.box(0, 7, 0, 1.5, 0.6, 1.5, main);
      for (let s = 0; s < 11; s++) k.cyl(0, 7.6 + s * 0.5, 0, 0.78 - s * 0.065, 0.84 - s * 0.065, 0.42, s % 2 ? trim : main, 12);
      k.cyl(0, 13.1, 0, 0.02, 0.13, 3.4, GOLD, 8);
      k.lamp(2.5, 2.5, 4.4, '#ffd08a', 1.2, 4);
    });
  });
  // 담장과 본당
  k.box(x0 - 28.4, 0, -depth / 2, 0.8, 3.4, depth + 4, '#f2ecdf');
  k.box(x0 - 28.4, 3.4, -depth / 2, 1.2, 0.3, depth + 4, '#b5482e');
  thaiHall(k, x0 - 44, -depth / 2, Math.PI / 2, 1.2);
  for (const z of [0.6, -depth - 0.6]) {
    k.box(x0 - 14, 0, z, 28, 3, 0.7, '#f2ecdf');
    k.box(x0 - 14, 3, z, 28.4, 0.3, 1.1, '#b5482e');
  }
  for (let i = 0; i < 5; i++) frangipani(k, x0 - 2 - i * 5.4, i % 2 ? -1.6 : -depth + 1.6, r);
}

/** 겹지붕 불당. 정면은 +z */
function thaiHall(k: Kit, x: number, z: number, ry: number, s: number) {
  k.at(x, 0, z, ry, () => {
    k.box(0, 0, -8, 16, 1.2, 20, '#e6decd');
    k.box(0, 1.2, -8, 11, 6.4, 16, '#f6f1e6');
    for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) k.cyl(sx * 6.6, 1.2, -15.4 + i * 3, 0.34, 0.4, 6.4, '#f6f1e6', 8);
    for (const dx of [-4, 4]) k.cyl(dx, 1.2, 1, 0.4, 0.44, 7.4, GOLD, 10);
    k.box(0, 1.2, 0.06, 2.6, 4.6, 0.2, k.lit ? '#ffcf7a' : '#8c2a1c', k.lit ? 'glow' : 'solid');
    const roof = (w: number, y: number, h: number, d: number, dz: number) => {
      k.at(0, 0, dz, Math.PI / 2, () => {
        k.gable(0, y, 0, d, h, w, '#c2562e');
        k.gable(0, y + 0.35, 0, d - 1.4, h, w - 1.4, '#2f7f58');
        for (const e of [-1, 1]) {
          for (const side of [-1, 1]) k.beam([e * (d / 2), y, side * (w / 2)], [e * (d / 2), y + h, 0], 0.34, GOLD);
          k.beam([e * (d / 2), y + h, 0], [e * (d / 2 + 0.7), y + h + 2, 0], 0.22, GOLD);
        }
      });
    };
    roof(17, 7.4, 4.6, 20, -8);
    roof(12.5, 9.6, 5.2, 16, -8);
    roof(9, 12, 5.4, 12, -8);
    k.lamp(0, 5, 3, '#ffce86', 1.4, 8);
  }, s);
}

function frangipani(k: Kit, x: number, z: number, r: () => number) {
  k.cyl(x, 0, z, 0.1, 0.18, 1.6, '#8d7a66', 6);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + r();
    const p: [number, number, number] = [x + Math.cos(a) * 1.1, 2.7 + r() * 0.5, z + Math.sin(a) * 1.1];
    k.beam([x, 1.5, z], p, 0.12, '#8d7a66');
    k.ball(p[0], p[1] + 0.3, p[2], 0.75, k.lit ? '#33684c' : '#5c9e58', [1.2, 0.6, 1.2], 'solid', true);
    for (let j = 0; j < 4; j++) k.ball(p[0] + (r() - 0.5) * 1.3, p[1] + 0.65 + r() * 0.15, p[2] + (r() - 0.5) * 1.3, 0.11, '#fff6e0', [1, 0.7, 1], 'solid', true);
  }
}

function watArun({ k, depth, r }: LandmarkContext) {
  plaza(k, depth, '#d6cdbb');
  const pale = k.lit ? '#cdbf9f' : '#e4ddcb';
  const tiles = ['#5f9f86', '#c97b5a', '#e0b65a', '#6f8fb0'];
  const prang = (x: number, z: number, s: number, stairs: boolean) => {
    k.at(x, 0, z, 0, () => {
      let y = 0;
      const tier = (w: number, h: number, steps: number) => {
        for (let i = 0; i < steps; i++) {
          const ww = w * (1 - i * 0.07);
          const hh = h / steps;
          k.box(0, y, 0, ww, hh * 0.78, ww, pale);
          k.box(0, y, 0, ww * 0.74, hh * 0.78, ww * 1.13, pale);
          k.box(0, y, 0, ww * 1.13, hh * 0.78, ww * 0.74, pale);
          k.box(0, y + hh * 0.78, 0, ww * 1.1, hh * 0.22, ww * 1.1, tiles[i % 4]);
          // 벽을 채운 자기 꽃
          for (let n = 0; n < 7; n++) for (const [rx, rz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
            const t = (n / 6 - 0.5) * ww * 0.66;
            k.box(rx ? rx * ww * 0.57 : t, y + hh * 0.3, rz ? rz * ww * 0.57 : t, ww * 0.05, ww * 0.05, ww * 0.05, tiles[(n + i) % 4], 'solid', [0.7, 0.7, 0]);
          }
          y += hh;
        }
      };
      tier(22, 8, 4);
      tier(14, 8, 4);
      tier(9, 7, 4);
      // 옥수수 모양의 몸통
      for (let i = 0; i < 13; i++) {
        const t = i / 13;
        const w = 6.4 * Math.cos(t * 1.28) + 0.7;
        k.cyl(0, y, 0, w / 2 * 0.95, w / 2, 1.3, i % 3 === 2 ? tiles[i % 4] : pale, 12);
        k.cyl(0, y + 1.3, 0, w / 2 * 1.06, w / 2 * 1.06, 0.2, pale, 12);
        y += 1.5;
      }
      k.cyl(0, y, 0, 0.05, 0.5, 5, GOLD, 8);
      for (const a of [0, 1.57]) k.beam([-Math.cos(a) * 1.3, y + 2.6, -Math.sin(a) * 1.3], [Math.cos(a) * 1.3, y + 2.6, Math.sin(a) * 1.3], 0.16, GOLD);
      if (stairs) {
        for (let i = 0; i < 16; i++) k.box(0, 0, 13.6 - i * 0.48, 3.2, 0.5 * (i + 1), 0.5, '#f0eadb');
        for (let i = 0; i < 16; i++) k.box(0, 8, 9.4 - i * 0.2, 2.2, 0.5 * (i + 1), 0.3, '#f0eadb');
      }
      k.lamp(0, 6, 15, '#ffc877', 2, 12);
      k.lamp(0, 26, 8, '#ffcf80', 1, 22);
    }, s);
  };
  prang(0, -depth + 12, 1, true);
  for (const sx of [-1, 1]) for (const dz of [20, -6]) prang(sx * 21, -depth + dz, 0.42, false);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) frangipani(k, s * (9 + (i % 2) * 2), -3 - i * 5, r);
  for (const s of [-1, 1]) {
    k.box(s * 7.2, 0, -2, 1.6, 4.4, 1.6, '#f2ecdf');
    k.taper(s * 7.2, 4.4, -2, 0.4, 1.9, 2.2, GOLD);
  }
  // 강물
  k.box(-70, -0.02, -20, 70, 0.06, 160, k.lit ? '#1b2f55' : '#8a9a78');
}

function paifang({ k, half, r }: LandmarkContext) {
  const red = k.lit ? '#d03a26' : '#c9361f';
  const z = -4.75;
  for (const s of [-1, 1]) {
    k.box(s * (half - 0.8), 0, z, 1.5, 1, 2.3, '#cfc6b4');
    k.cyl(s * (half - 0.8), 1, z, 0.42, 0.46, 8, red, 14);
    for (let y = 1.6; y < 8.6; y += 1.2) k.cyl(s * (half - 0.8), y, z, 0.48, 0.48, 0.14, GOLD, 14);
  }
  k.box(0, 6.6, z, half * 2, 0.8, 0.7, '#1f7f6a');
  k.box(0, 8.6, z, half * 2 + 1, 0.8, 0.9, red);
  k.sign('耀華力路', 0, 7.95, z + 0.42, 6.4, 1.25, { bg: '#8c1c12', fg: '#ffd45a', border: '#ffd45a', bright: true });
  k.sign('เยาวราช', 0, 7.95, z - 0.42, 6.4, 1.25, { bg: '#8c1c12', fg: '#ffd45a', border: '#ffd45a', bright: true }, Math.PI);
  for (const [w, y] of [[half * 2 + 3, 9.4], [half * 1.15, 11.3]]) {
    k.gable(0, y, z, w, 1.5, 3.2, GOLD);
    k.box(0, y + 1.4, z, w + 0.3, 0.25, 0.4, '#b5482e');
    for (const s of [-1, 1]) k.beam([(s * w) / 2, y + 0.2, z], [s * (w / 2 + 1), y + 1.4, z], 0.3, GOLD);
  }
  k.box(0, 10.5, z, half, 1, 0.8, red);
  for (const x of [-2.6, 0, 2.6]) k.lantern(x, 5.7, z, 0.42, '#e8432a', true);

  // 길 위로 겹겹이 걸린 금은방과 식당 간판
  const words = ['金行', '酒樓', '魚翅', '燕窩', '藥行', '和成興', '大金行', '茶莊', '海鮮', '老店'];
  for (let i = 0; i < 15; i++) {
    const s = i % 2 ? 1 : -1;
    const zz = 18 - i * 5.4 - (Math.abs(18 - i * 5.4 - z) < 3 ? 2.5 : 0);
    const word = words[i % words.length];
    const len = [...word].length * 1.15 + 0.4;
    const x = s * (half - 1.1 - r() * 0.8);
    const y = 6.4 + (i % 3) * 1.1;
    const color = pick(['#b81f16', '#c8321f', '#8c1c12', '#146b54', '#c98a10'], r);
    k.sign(word, x, y, zz, 1.5, len, { bg: color, fg: '#ffd95e', border: '#ffd95e', stacked: true, both: true });
    k.beam([x, y + len / 2 - 0.2, zz], [s * (half + 0.3), y + len / 2 - 0.2, zz], 0.08, '#2a2d35');
    k.lamp(x, y - 0.5, zz + 0.8, '#ff6a4a', 0.8, 5);
  }
  // 가게 앞을 막지 않게 문 바로 앞뒤에 세운다.
  tuktuk(k, -half + 1, 1.7, 0.06, '#1f6fb5');
  tuktuk(k, half - 1, -8.9, Math.PI, '#2d8f5a');
}

function lake({ k, half, depth, r, live, animate }: LandmarkContext) {
  const x0 = -half - 5;
  k.box(-half - 2.5, 0.015, -depth / 2, 5, 0.05, depth, '#cbb994');
  k.box(x0 - 32, 0.02, -depth / 2, 63, 0.05, depth + 26, k.lit ? '#1c3763' : '#6fb0c2');
  for (let i = 0; i < 26; i++) k.ball(x0 - 0.1, 0.1, 1 - i * 1.9, 0.5, '#a9a193', [0.9, 0.6, 1.2], 'solid', true);
  for (let i = 0; i < 16; i++) k.cyl(x0 - 3 - r() * 12, 0.08, -r() * depth, 0.5, 0.5, 0.03, k.lit ? '#2f6a4c' : '#5f9f58', 9);
  const leaves = GREEN(k);
  for (let i = 0; i < 18; i++) k.tree(x0 - 64 - r() * 12, 8 - i * 4, 8 + r() * 4, leaves[i % 3]);
  // 건너편 도심
  farCity(k, r, x0 - 20, -depth / 2, 95, 190, 60, 85, (x) => x < x0 - 78);

  // 백조 보트
  for (let i = 0; i < 3; i++) {
    const swan = new Kit(k.palette);
    const body = ['#fbfbf8', '#ffd9e2', '#fbfbf8'][i];
    swan.ball(0, 0.4, 0, 1.2, body, [0.85, 0.6, 1.4]);
    swan.beam([0, 0.8, 1.2], [0, 2.1, 1.5], 0.34, body);
    swan.ball(0, 2.3, 1.65, 0.36, body);
    swan.box(0, 2.2, 2.05, 0.18, 0.14, 0.4, '#f0942a');
    for (const s of [-1, 1]) swan.ball(s * 0.95, 0.8, -0.3, 0.8, body, [0.25, 0.6, 1.2]);
    swan.box(0, 1.9, -0.2, 1.6, 0.08, 1.8, ['#c8321f', '#1d6f8f', '#e0a52e'][i]);
    for (const s of [-1, 1]) swan.box(s * 0.7, 1, -0.9, 0.06, 0.95, 0.06, '#e8eaea');
    const g = swan.build();
    live.add(g);
    const phase = i * 2.1;
    animate.push((t) => {
      const a = t * 0.07 + phase;
      g.position.set(x0 - 16 + Math.cos(a) * (9 + i * 2), 0.05 + Math.sin(t * 1.6 + i) * 0.04, -depth / 2 + Math.sin(a) * (13 + i));
      g.rotation.y = -a;
    });
  }
  // 느긋한 물왕도마뱀
  const lizard = new Kit(k.palette);
  lizard.ball(0, 0.16, 0, 0.3, '#4d5440', [0.7, 0.5, 2.1]);
  lizard.ball(0, 0.2, 0.75, 0.15, '#565d47', [0.8, 0.7, 1.6]);
  lizard.beam([0, 0.14, -0.5], [0.12, 0.07, -1.7], 0.13, '#4d5440');
  for (const s of [-1, 1]) for (const z of [-0.3, 0.35]) lizard.beam([s * 0.15, 0.15, z], [s * 0.42, 0.03, z + 0.1], 0.09, '#434a38');
  const liz = lizard.build();
  live.add(liz);
  animate.push((t) => {
    const a = (t * 0.25) % 24;
    liz.position.set(x0 + 0.9 + Math.sin(t * 0.8) * 0.12, 0.02, -8 - (a < 12 ? a : 24 - a));
    liz.rotation.y = (a < 12 ? Math.PI : 0) + Math.sin(t * 2.4) * 0.14;
  });
}

function mahanakhon({ k, depth, r }: LandmarkContext) {
  plaza(k, depth, '#bfc2bf');
  const z = -depth + 12;
  const glass = k.lit ? '#2b406c' : '#86aabd';
  const edge = k.lit ? '#566a96' : '#c2d2d9';
  const N = 6;
  const u = 2.7;
  // 나선을 따라 픽셀이 떨어져 나간 탑
  for (let f = 0; f < 34; f++) {
    const y = f * 2.5;
    const turn = f * 0.42;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        if (i > 0 && i < N - 1 && j > 0 && j < N - 1) continue;
        const a = Math.atan2(j - 2.5, i - 2.5);
        const diff = Math.abs(Math.atan2(Math.sin(a - turn), Math.cos(a - turn)));
        const bite = f > 3 && f < 33 && diff < 0.62;
        if (bite && r() < 0.86) continue;
        const x = (i - 2.5) * u;
        const zz = z + (j - 2.5) * u;
        const lit = k.lit && r() < 0.5;
        k.box(x, y, zz, u, 2.2, u, lit ? pick(['#ffdf9e', '#ffe9c4', '#cfe2ff'], r) : glass, lit ? 'glow' : 'solid');
        k.box(x, y + 2.2, zz, u + 0.06, 0.3, u + 0.06, edge);
      }
    }
    k.box(0, y, z, u * (N - 2.1), 2.5, u * (N - 2.1), k.lit ? '#394f7c' : '#a9c0cb');
  }
  k.box(0, 85, z, u * N, 0.5, u * N, edge);
  k.lamp(0, 87, z, '#ffd9a0', 1, 20);
  // 앞을 지나는 스카이트레인 고가
  for (const x of [-34, -17, 17, 34]) {
    k.box(x, 0, -10, 1.6, 8, 1.6, '#b3b3ac');
    k.box(x, 8, -10, 7, 1, 2, '#b3b3ac');
  }
  k.box(0, 9, -10, 90, 1.2, 6, '#c2c2bb');
  for (const dz of [-3, 3]) k.box(0, 10.2, -10 + dz, 90, 0.9, 0.25, '#d3d3cd');
  for (let i = 0; i < 3; i++) {
    k.box(-18 + i * 12.5, 10.5, -10, 12, 3, 2.8, '#f2f4f5');
    k.box(-18 + i * 12.5, 11, -8.58, 12, 0.4, 0.06, '#1f4f9c');
    for (let w = 0; w < 6; w++) k.box(-23 + i * 12.5 + w * 2, 11.7, -8.58, 1.4, 1.1, 0.08, k.lit ? '#ffe9b8' : '#3f5a6c', k.lit ? 'glow' : 'solid');
  }
  const leaves = GREEN(k);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.tree(s * (12 + (i % 2) * 4), -16 - i * 4, 6 + r() * 2, leaves[i % 3]);
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) k.at(s * 32, 0, -20 - i * 20, (-s * Math.PI) / 2, () => tower(k, 17, r, 36 + i * 14));
}

function plaza(k: Kit, depth: number, color: string) {
  k.box(0, 0.01, -depth / 2, 64, 0.03, depth + 4, color);
  for (let z = -2; z > -depth; z -= 4) k.box(0, 0.035, z, 64, 0.01, 0.08, '#8f8b82');
  for (let x = -28; x <= 28; x += 4) k.box(x, 0.035, -depth / 2, 0.08, 0.01, depth, '#8f8b82');
}
