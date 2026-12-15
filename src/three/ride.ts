import * as THREE from 'three';
import type { City, Leg, Spot, TransitMode } from '../data/types';
import { LANDMARKS } from '../utils/street';
import type { SkyPhase } from '../utils/timeAndSound';
import { car, farCity, pick, shophouse, streetLamp } from './buildings';
import type { World } from './engine';
import { Kit, LampPool, PALETTE3D, addAtmosphere, rng } from './kit';
import { drawLandmark } from './landmarks';
import { Orbit } from './orbit';
import { Person, TRAVELER, randomLook } from './people';

/** 경유지 사이의 거리(m). 실제 축척이 아니라 속도감을 위한 값이다. */
const GAP: Record<TransitMode, number> = { train: 120, metro: 90, bus: 70, taxi: 80, boat: 34, walk: 20 };

/** 일본과 태국은 차가 왼쪽으로 다닌다. -z로 달릴 때 왼쪽은 -x다. */
const LANE = -1.9;

/** 경유지마다 속도를 줄였다가 다시 낸다. */
export function rideDistance(progress: number, segments: number, gap: number): number {
  const at = Math.min(segments - 1e-6, Math.max(0, progress) * segments);
  const n = Math.floor(at);
  const t = at - n;
  return (n + t * 0.22 + t * t * (3 - 2 * t) * 0.78) * gap;
}

interface RideOptions {
  leg: Leg;
  startedAt: number;
  durationMs: number;
  city: City;
  sky: SkyPhase;
  target: Spot;
  seed: number;
}

/** 탈것이 실제 경유지를 차례로 지나가는 장면. 탈것은 -z로 달린다. */
export function createRide({ leg, startedAt, durationMs, city, sky, target, seed }: RideOptions): World {
  const { mode } = leg;
  const stops = [leg.from, ...(leg.via ?? []), leg.toStop];
  const gap = GAP[mode];
  const total = (stops.length - 1) * gap;
  const underground = mode === 'metro';
  const palette = underground ? { ...PALETTE3D.night, top: '#0b0e16', horizon: '#0b0e16', sunPower: 0.4, hemiPower: 2.4, fogNear: 34, fogFar: 140 } : PALETTE3D[sky];
  const r = rng(seed * 71 + 3);
  const th = city.currency.code === 'THB';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 900);
  const air = addAtmosphere(scene, palette, 34);
  const k = new Kit(palette);
  const animate: ((t: number) => void)[] = [];
  const people: Person[] = [];
  const addPerson = (x: number, y: number, z: number, ry: number) => {
    const person = new Person(randomLook(r, th), false);
    person.root.position.set(x, y, z);
    person.root.rotation.y = ry;
    scene.add(person.root);
    people.push(person);
  };
  const live = new THREE.Group();

  const z1 = 110;
  const z0 = -total - 130;
  const ending = !underground && LANDMARKS[target.scene].at === 'end';
  const aside = mode === 'boat' ? -40 : mode === 'train' ? -48 : 0;
  const beyond = mode === 'boat' ? -total + 8 : -total - (mode === 'train' ? 18 : 60);
  /** 목적지 랜드마크가 들어설 자리 */
  const reserved = (x: number, z: number) => ending && (mode === 'train' ? x < -26 && Math.abs(z - beyond) < 50 : mode !== 'boat' && z < beyond + 6);

  if (mode === 'boat') river(k, r, z1, z0, total, stops, th);
  else if (underground) tunnel(k, z1, z0, stops, gap, city.ink, addPerson);
  else if (mode === 'train') railway(k, r, z1, z0, stops, gap, city, th, addPerson, leg.from.includes('공항') && city.id === 'osaka', leg.line.includes('BTS'), reserved);
  else road(k, r, z1, z0, stops, gap, city, th, reserved);

  // 배와 지상 열차는 목적지의 랜드마크가 앞에서 다가온다.
  if (ending) {
    live.position.set(aside, 0, beyond);
    k.at(aside, 0, beyond, mode === 'taxi' || mode === 'bus' ? 0 : Math.PI / 2, () =>
      drawLandmark(target.scene, { k, half: 7, depth: LANDMARKS[target.scene].depth, r, th, live, animate }),
    );
  }
  scene.add(k.build(), live);
  if (palette.lit && ending) {
    const flood = new THREE.PointLight('#ffd2a0', 220, 120, 1.35);
    flood.position.set(live.position.x + (mode === 'boat' ? 12 : 0), 17, live.position.z);
    scene.add(flood);
  }

  const vehicle = buildVehicle(mode, leg.line, city, palette, r, th);
  scene.add(vehicle.group);
  const lamps = new LampPool(scene, [...k.lamps], palette.lit, 5);

  const home = {
    train: { yaw: 2.05, pitch: 0.17, distance: 23 },
    metro: { yaw: 2.05, pitch: 0.12, distance: 20 },
    boat: { yaw: 0.75, pitch: 0.2, distance: 13 },
    taxi: { yaw: -0.45, pitch: 0.24, distance: 9.5 },
    bus: { yaw: -0.5, pitch: 0.24, distance: 15 },
    walk: { yaw: 0, pitch: 0.2, distance: 8 },
  }[mode];
  const orbit = new Orbit(home);
  const focus = new THREE.Vector3();
  let last = 0;

  return {
    scene,
    camera,
    attach: orbit.attach,
    update(dt, time) {
      const d = rideDistance((Date.now() - startedAt) / durationMs, stops.length - 1, gap);
      const speed = last === 0 ? 0 : (d - last) / Math.max(dt, 0.001);
      last = d;
      vehicle.group.position.z = -d;
      vehicle.update(time, speed, dt);
      focus.set(vehicle.focus.x, vehicle.focus.y, vehicle.focus.z - d);
      orbit.update(camera, focus, dt, time);
      people.forEach((p) => p.root.position.distanceToSquared(focus) < 2500 && p.animate(dt, 0));
      animate.forEach((fn) => fn(time));
      air.follow(camera, focus);
      lamps.update(focus, dt);
    },
  };
}

/* ---------- 길가 풍경 ---------- */

/** 빠르게 지나가는 건물. 창문 줄만 그린다. */
function passing(k: Kit, w: number, h: number, r: () => number, th: boolean) {
  const walls = k.lit ? ['#3a4260', '#4a4a62', '#2f3a58', '#564a58'] : th ? ['#e8d3b0', '#c4d4c8', '#e2bfae', '#d8dcde'] : ['#d6cfc2', '#b9b2a6', '#c79f86', '#a9b4ba', '#e2ded4'];
  k.box(0, 0, -5, w - 0.6, h, 10, pick(walls, r));
  k.box(0, h, -5, w - 0.4, 0.4, 10.2, '#6f7680');
  const rows = Math.floor((h - 1) / 3.1);
  const cols = Math.max(2, Math.round(w / 2.6));
  for (let f = 0; f < rows; f++) {
    for (let c = 0; c < cols; c++) {
      const on = k.lit && r() < 0.6;
      k.box((c - (cols - 1) / 2) * (w / cols), 1.1 + f * 3.1, 0.03, (w / cols) * 0.55, 1.4, 0.1, on ? pick(['#ffd48a', '#ffe6b8', '#cfe2ff'], r) : k.lit ? '#26304d' : '#7fa3b8', on ? 'glow' : 'solid');
    }
  }
}

function bank(k: Kit, r: () => number, x: number, side: -1 | 1, z1: number, z0: number, th: boolean, skip: (z: number) => boolean, detail = 0.25) {
  for (let z = z1; z > z0; ) {
    const w = 9 + r() * 7;
    const mid = z - w / 2;
    if (!skip(mid)) {
      k.at(side * x, 0, mid, side === 1 ? -Math.PI / 2 : Math.PI / 2, () => {
        const roll = r();
        if (roll < detail) shophouse(k, w, r, th);
        else if (roll < 0.86) passing(k, w, 6 + r() * 14, r, th);
        else for (let i = 0; i < 3; i++) k.tree(-w / 3 + (i * w) / 3, -2 - r() * 3, 6 + r() * 3, k.lit ? '#2c5d46' : '#57985a');
      });
    }
    z -= w;
  }
}

type AddPerson = (x: number, y: number, z: number, ry: number) => void;

function railway(k: Kit, r: () => number, z1: number, z0: number, stops: string[], gap: number, city: City, th: boolean, addPerson: AddPerson, sea: boolean, elevated: boolean, reserved: (x: number, z: number) => boolean) {
  const mid = (z1 + z0) / 2;
  const len = z1 - z0;
  const shore = -gap * 1.1;
  const floor = elevated ? -8 : 0;
  const below = (draw: () => void) => k.at(0, floor, 0, 0, draw);
  below(() => k.box(0, -0.5, sea ? (shore + z0) / 2 : mid, 500, 0.4, sea ? shore - z0 : len, k.lit ? '#3b4648' : elevated ? '#7d8288' : th ? '#8fae74' : '#93a581'));
  if (elevated) {
    // 도로 위로 놓인 고가 선로
    k.box(0, -1.4, mid, 10, 1.3, len, '#c2c2bb');
    for (const s of [-1, 1]) k.box(s * 4.9, -0.2, mid, 0.25, 1, len, '#d3d3cd');
    for (let z = z1; z > z0; z -= 22) {
      k.box(0, -8, z, 1.8, 6, 1.8, '#b3b3ac');
      k.box(0, -2.4, z, 8, 1, 2.2, '#b3b3ac');
    }
    below(() => {
      for (let z = z1 - 8, i = 0; z > z0; z -= 19, i++) car(k, i % 3 ? 8 : 11.5, z, 0, pick(['#e8eaeb', '#2b2f37', '#8c1f26', '#3b5f8f', '#ee5a9b'], r));
    });
  }
  if (sea) {
    // 간사이공항 연락교: 바다 위를 달린다
    k.box(0, -7, (z1 + shore) / 2 + 40, 900, 0.4, z1 - shore + 80, k.lit ? '#14264a' : '#3f8fb5');
    k.box(0, -1.4, (z1 + shore) / 2, 12, 1.2, z1 - shore, '#b9c0c3');
    for (let z = z1; z > shore; z -= 14) {
      for (const s of [-1, 1]) {
        k.beam([s * 5.8, -1, z], [s * 5.8, -4.8, z - 7], 0.35, '#cfd5d8');
        k.beam([s * 5.8, -4.8, z - 7], [s * 5.8, -1, z - 14], 0.35, '#cfd5d8');
      }
      if (Math.round(z / 14) % 4 === 0) k.box(0, -12, z, 6, 11, 3, '#a9b1b5');
    }
    for (const s of [-1, 1]) k.beam([s * 5.8, -4.8, z1], [s * 5.8, -4.8, shore], 0.4, '#cfd5d8');
    k.box(0, -3, shore + 1, 500, 2.6, 3, '#9a958a');
  }
  k.box(0, -0.12, mid, 8.4, 0.16, len, '#8b8378');
  for (let z = z1; z > z0; z -= 1.5) k.box(0, 0.02, z, 2.6, 0.1, 0.34, '#6a5a4c');
  for (const x of [-0.75, 0.75]) k.box(x, 0.1, mid, 0.09, 0.16, len, '#c3cbd0');
  for (let z = z1 - 8; z > z0; z -= 34) {
    if (stops.some((_, i) => Math.abs(z + i * gap) < 23)) continue; // 승강장에는 기둥을 세우지 않는다
    k.box(-2.6, 0, z, 0.22, 6.6, 0.22, '#7d868c');
    k.beam([-2.6, 6, z], [0.4, 6, z], 0.12, '#7d868c');
  }
  k.beam([0, 5.6, z1], [0, 5.6, z0], 0.04, '#33373f');

  const inSea = (z: number) => sea && z > shore - 4;
  below(() => bank(k, r, 15, -1, z1, z0, th, (z) => inSea(z), 0.2));
  for (let z = z1; z > z0; z -= 9) if (!inSea(z) && !elevated && r() < 0.8) k.ball(22 + r() * 10, 0.2, z, 1 + r() * 0.8, k.lit ? '#2c5d46' : '#6aa35e', [1, 0.8, 1], 'solid', true);
  below(() => {
    bank(k, r, elevated ? 20 : 46, 1, z1, z0, th, (z) => inSea(z), 0);
    farCity(k, r, 0, mid, 70, 260, sea ? 30 : 60, elevated ? 70 : 40, (x, z) => Math.abs(x) > 60 && !inSea(z) && !reserved(x, z));
  });
  stops.forEach((name, i) => platform(k, name, -i * gap, city.ink, addPerson, r, 0));
}

function platform(k: Kit, name: string, z: number, ink: string, addPerson: AddPerson, r: () => number, dim: number) {
  const len = 44;
  k.box(-5.4, 0, z, 6.4, 1.15, len, k.lit && !dim ? '#7d8596' : '#c6cbcc');
  k.box(-2.5, 1.15, z, 0.5, 0.03, len, '#f2c230');
  k.box(-5.6, 5.3, z, 6.8, 0.25, len, '#e3e7e8');
  k.box(-5.6, 5.18, z, 0.4, 0.12, len - 2, '#fff2d0', k.lit ? 'glow' : 'solid');
  for (let dz = -len / 2 + 3; dz < len / 2; dz += 8) k.box(-6.4, 1.15, z + dz, 0.35, 4.2, 0.35, ink);
  // 기차 지붕 위로도 읽히는 큰 역명판
  for (const dz of [-13, 0, 13]) k.sign(name, -2.2, 6.35, z + dz, Math.min(9, [...name].length * 1.05 + 1.2), 1.5, { bg: '#ffffff', fg: '#11141b', border: ink, bright: true }, Math.PI / 2);
  k.lamp(-4.5, 4.6, z + 8, '#fff0d0', 1.6, 0);
  k.lamp(-4.5, 4.6, z - 8, '#fff0d0', 1.6, 0);
  for (let i = 0; i < 6; i++) addPerson(-3.6 - r() * 2.4, 1.15, z - 16 + i * 6 + r() * 2, Math.PI / 2 + (r() - 0.5) * 1.2);
}

function tunnel(k: Kit, z1: number, z0: number, stops: string[], gap: number, ink: string, addPerson: AddPerson) {
  const mid = (z1 + z0) / 2;
  const len = z1 - z0;
  k.box(-2, -0.4, mid, 34, 0.4, len, '#2b2e36');
  k.box(-9.4, 0, mid, 0.6, 9, len, '#39404d');
  k.box(-2, 8.6, mid, 16, 0.4, len, '#2a2f3a');
  for (const x of [-0.75, 0.75]) k.box(x, 0, mid, 0.09, 0.2, len, '#9aa4ab');
  for (let z = z1; z > z0; z -= 1.6) k.box(0, -0.02, z, 2.6, 0.08, 0.36, '#4a4640');
  for (let z = z1; z > z0; z -= 7) {
    k.box(-9, 0, z, 0.5, 8.6, 0.7, '#4a5261');
    k.box(-9, 5.6, z - 3.5, 0.2, 0.2, 2, '#ffe6b0', 'glow');
    for (const y of [2, 2.4, 2.8]) k.box(-8.95, y, z - 3.5, 0.1, 0.08, 6.4, '#20242d');
  }
  for (let z = z1; z > z0; z -= 20) k.lamp(-6, 5.5, z, '#ffe2b0', 0.9, 0);
  const r = rng(stops.length * 13 + 5);
  stops.forEach((name, i) => {
    const z = -i * gap;
    k.box(-9, 1.1, z, 0.5, 6.4, 44, '#e6e4da');
    k.box(-8.7, 2.6, z, 0.12, 0.7, 44, ink);
    for (let j = 0; j < 4; j++) k.box(-8.7, 3.8, z - 16 + j * 10.5, 0.14, 2, 5, pick(['#2f7fb5', '#e08a3a', '#2d8f6f', '#b8405a', '#f0c94a'], r), 'glow');
    platform(k, name, z, ink, addPerson, r, 1);
  });
}

function road(k: Kit, r: () => number, z1: number, z0: number, stops: string[], gap: number, city: City, th: boolean, reserved: (x: number, z: number) => boolean) {
  const mid = (z1 + z0) / 2;
  const len = z1 - z0;
  k.box(0, -0.4, mid, 500, 0.4, len, k.lit ? '#3a4044' : '#a3a896');
  k.box(0, 0.01, mid, 15, 0.02, len, '#474c56');
  for (const s of [-1, 1]) k.box(s * 9, 0, mid, 3, 0.16, len, '#bdb8ad');
  for (let z = z1; z > z0; z -= 7) for (const x of [-3.6, 3.6]) k.box(x, 0.03, z, 0.16, 0.01, 3, '#eef0ee');
  k.box(0, 0.03, mid, 0.14, 0.012, len, '#f2c230');
  for (const s of [-1, 1] as const) bank(k, r, 12, s, z1, z0, th, (z) => reserved(0, z - 8), 0.5);
  for (let z = z1; z > z0; z -= 24) for (const s of [-1, 1] as const) streetLamp(k, s * 7.9, z, -s as 1 | -1);
  for (let z = z1; z > z0; z -= 26) car(k, -LANE + (r() < 0.5 ? 3.6 : 0), z - r() * 12, 0, pick(['#e8eaeb', '#2b2f37', '#8c1f26', '#3b5f8f', '#e7d23a', '#ee5a9b'], r));
  farCity(k, r, 0, mid, 50, 240, 60, 60, (x, z) => Math.abs(x) > (reserved(x, z) ? 60 : 34));
  stops.forEach((name, i) => {
    const z = -i * gap - 6;
    for (const x of [-7.8, 7.8]) k.box(x, 0, z, 0.4, 7.6, 0.4, '#8b949a');
    k.box(0, 7.4, z, 16, 0.4, 0.4, '#8b949a');
    k.sign(name, -2.4, 6.2, z + 0.2, Math.min(9, [...name].length * 1 + 1.4), 1.8, { bg: city.ink, border: '#ffffff', bright: true });
  });
}

function river(k: Kit, r: () => number, z1: number, z0: number, total: number, stops: string[], th: boolean) {
  const mid = (z1 + z0) / 2;
  const len = z1 - z0 + 200;
  k.box(0, -0.4, mid, 52, 0.3, len, k.lit ? '#1b2f55' : '#7a9482');
  for (let i = 0; i < 160; i++) k.box((r() - 0.5) * 46, -0.1, z1 - r() * (z1 - z0), 0.8 + r() * 2, 0.02, 0.07, k.lit ? pick(['#ffcf80', '#7fa8e8', '#ff9a6a'], r) : '#a8bfae', k.lit ? 'glow' : 'solid');
  for (const s of [-1, 1]) {
    k.box(s * 76, -0.4, mid, 100, 0.9, len, k.lit ? '#35404a' : '#9aa88a');
    k.box(s * 26.2, -0.6, mid, 0.6, 1.5, len, '#b5aa97');
    for (let z = z1; z > z0; z -= 3) k.cyl(s * 25.6, -0.6, z, 0.12, 0.14, 1.5, '#6a543f', 6);
  }
  bank(k, r, 29, 1, z1, z0, th, () => false, 0.45);
  bank(k, r, 29, -1, z1, z0, th, (z) => z < -total + 44, 0.45);
  farCity(k, r, 0, mid, 70, 220, 46, 40, (x) => x > 46);
  stops.forEach((name, i) => {
    const z = 4 - (i * total) / (stops.length - 1);
    const pier = i === 0 || i === stops.length - 1;
    const x = i === stops.length - 1 ? -9 : pier ? 8 : -7;
    k.box(x, -0.2, z - 3, pier ? 7 : 2.4, 0.4, pier ? 8 : 2.4, pier ? '#8d6a48' : '#e0702e');
    for (const dx of [-0.9, 0.9]) k.cyl(x + dx, 0, z - 3, 0.07, 0.09, 3, '#59616b', 6);
    k.sign(name, x, 3.2, z - 3, Math.min(6, [...name].length * 0.62 + 0.8), 1.1, { bg: '#ffffff', fg: '#11141b', border: '#0b7a5c', both: true, bright: true });
    k.lamp(x, 3.6, z - 1.5, '#ffe0b0', 1, 2);
  });
}

/* ---------- 탈것 ---------- */

interface Vehicle {
  group: THREE.Group;
  focus: THREE.Vector3;
  update: (time: number, speed: number, dt: number) => void;
}

function buildVehicle(mode: TransitMode, line: string, city: City, palette: (typeof PALETTE3D)['day'], r: () => number, th: boolean): Vehicle {
  const k = new Kit(palette);
  const group = new THREE.Group();
  /** top은 앉는 면의 높이 */
  const seat = (x: number, top: number, z: number, ry: number, traveler = false, size = 1) => {
    const p = new Person(traveler ? TRAVELER : randomLook(r, th), false);
    p.sit(x, top, z, ry, size);
    group.add(p.root);
  };

  if (mode === 'train' || mode === 'metro') {
    const rapit = line.includes('라피트');
    const skyliner = line.includes('스카이라이너');
    const bodyColor = rapit ? '#20366f' : skyliner ? '#f4f6f8' : '#e3e8ea';
    const stripe = rapit ? '#8d97ad' : skyliner ? '#1f3f9c' : city.ink;
    const express = rapit || skyliner;
    const carLen = 17;
    const cars = 4;
    for (let c = 0; c < cars; c++) {
      const z = c * (carLen + 0.7);
      const lead = c === 0;
      const front = z - carLen / 2;
      k.box(0, 0.95, z, 2.8, 0.14, carLen, '#6d7780');
      for (const s of [-1, 1]) {
        k.box(s * 1.4, 1.05, z, 0.1, 1, carLen, bodyColor);
        k.box(s * 1.45, 1.35, z, 0.04, 0.26, carLen, stripe);
        k.box(s * 1.4, 3.05, z, 0.1, 0.65, carLen, bodyColor);
        // 창과 창 사이의 기둥, 그리고 문
        for (let i = 0; i <= 8; i++) k.box(s * 1.4, 2.05, front + (carLen / 8) * i, 0.1, 1, i % 4 === 2 ? 0.95 : 0.34, bodyColor);
        k.box(s * 1.42, 2.05, z, 0.04, 1, carLen, '#bcd6e2', 'glass');
        for (const dz of [-carLen / 4, carLen / 4]) k.box(s * 1.46, 1.05, z + dz, 0.04, 2.4, 1.1, rapit ? '#2a4384' : '#cdd5d9');
      }
      k.box(0, 3.65, z, 2.7, 0.2, carLen, rapit ? '#1a2c5c' : '#c9d1d5');
      k.box(0, 3.83, z, 1.5, 0.24, carLen * 0.6, '#9aa4aa');
      k.box(0, 3.5, z, 0.5, 0.06, carLen - 1, '#fff3d4', 'glow');
      for (const dz of [-carLen / 2 + 2.6, carLen / 2 - 2.6]) {
        k.box(0, 0.35, z + dz, 2.2, 0.6, 3, '#343a43');
        for (const s of [-1, 1]) for (const w of [-0.9, 0.9]) k.bar(s * 0.8, 0.42, z + dz + w, 0.4, 0.16, 'x', '#1a1d23', 14);
      }
      k.box(0, 1.05, z + carLen / 2, 2.7, 2.6, 0.1, bodyColor);
      if (lead) {
        if (express) {
          // 둥글게 내민 앞머리
          k.ball(0, 2.05, front + 0.3, 1.4, bodyColor, [1, 1.16, rapit ? 1.9 : 2.5]);
          k.ball(0, 2.75, front - 0.75, 0.9, '#131820', [1.1, 0.72, 1.5]);
          for (const s of [-1, 1]) k.ball(s * 0.62, 1.6, front - (rapit ? 2 : 2.6), 0.2, '#fff6d8', [1, 1, 1], 'glow');
          if (rapit) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.ball(s * 1.4, 2.55, front + 2.4 + i * 4.2, 0.42, '#10151f', [0.12, 1, 1]);
        } else {
          k.box(0, 1.05, front, 2.8, 2.7, 0.14, bodyColor);
          k.box(0, 2.1, front - 0.08, 2.4, 1.2, 0.06, '#141a22');
          k.box(0, 1.3, front - 0.09, 2.7, 0.3, 0.04, stripe);
          for (const s of [-1, 1]) k.box(s * 1, 1.65, front - 0.1, 0.36, 0.2, 0.06, '#fff6d8', 'glow');
          k.box(0, 3.35, front - 0.09, 1.2, 0.28, 0.04, '#ffb43a', 'glow');
        }
      } else k.box(0, 1.05, front, 2.7, 2.6, 0.1, bodyColor);
      for (let i = 0; i < 8; i++) {
        if (i % 4 === 2) continue;
        for (const s of [-1, 1]) {
          const sz = front + 1.1 + i * (carLen / 8);
          k.box(s * 0.95, 1.1, sz, 0.75, 0.42, 1.2, '#2c5f7f');
          if (express) k.box(s * 0.95, 1.52, sz + 0.52, 0.75, 0.72, 0.14, '#234b64');
          if (r() < 0.42 && !(lead && i === 4)) seat(s * (express ? 0.92 : 0.85), 1.52, express ? sz - 0.28 : sz, express ? Math.PI : (-s * Math.PI) / 2);
        }
      }
      // 여행자는 특급이면 앞을 보고, 통근 열차면 건너편 창을 보고 앉는다.
      if (lead) seat(express ? 0.92 : -0.85, 1.52, front + 1.1 + 4 * (carLen / 8) - (express ? 0.28 : 0), express ? Math.PI : Math.PI / 2, true);
    }
    group.add(k.build());
    const glow = new THREE.PointLight('#ffe9c0', palette.lit ? 10 : 3, 12, 1.5);
    glow.position.set(0.6, 3, carLen + 0.7);
    const head = new THREE.PointLight('#fff0cc', palette.lit ? 60 : 0, 26, 1.5);
    head.position.set(5, 5, -6);
    group.add(glow, head);
    return {
      group,
      focus: new THREE.Vector3(0.6, 2.1, -2.5),
      update: (t, speed) => {
        group.position.y = Math.sin(t * 17) * 0.012 * Math.min(1, speed / 20);
        group.rotation.z = Math.sin(t * 2.3) * 0.005;
      },
    };
  }

  if (mode === 'boat') {
    k.box(0, 0, 0, 3, 0.9, 11, '#8c4a2a');
    k.box(0, 0.5, 0, 3.1, 0.2, 11.1, '#f0c24a');
    k.at(0, 0, -7, 0, () => k.taper(0, 0, 0, 1.2, 3, 1.2, '#8c4a2a', 1.2));
    k.beam([0, 0.8, -8], [0, 2.6, -9.6], 0.3, '#f0c24a');
    for (const [y, c] of [[2, '#e2506a'], [1.8, '#f0c24a'], [1.6, '#5fa88a']] as const) k.ball(0, y, -9 - (y - 1.6), 0.22, c);
    k.box(0, 0.86, 0, 2.7, 0.06, 10.4, '#a8744a');
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.box(s * 1.4, 0.9, -4.6 + i * 2.3, 0.1, 2, 0.1, '#f4efe4');
    k.box(0, 2.9, 0, 3.3, 0.14, 10.6, '#2f9a8a');
    k.box(0, 3.04, 0, 2.2, 0.1, 10.2, '#3bb09e');
    for (let i = 0; i < 4; i++) {
      const z = -3.4 + i * 2.2;
      k.box(0, 0.9, z, 2.5, 0.4, 0.6, '#c97f10');
      for (const x of [-0.8, 0.8]) {
        if (i === 1 && x > 0) seat(x, 1.3, z - 0.05, Math.PI, true);
        else if (r() < 0.7) seat(x, 1.3, z - 0.05, Math.PI);
      }
    }
    k.lamp(0, 2.7, 0, '#ffe2ae', 1, 2.4);
    const wake = new Kit(palette);
    for (let i = 0; i < 12; i++) for (const s of [-1, 1]) wake.box(s * (1.6 + i * 0.55), -0.08, 2 + i * 1.6, 0.16, 0.03, 1.8, '#e8f2f0', 'solid', [0, s * 0.32, 0]);
    group.add(k.build());
    const trail = wake.build();
    const deck = new THREE.PointLight('#ffdca6', palette.lit ? 26 : 0, 14, 1.5);
    deck.position.set(0, 2.4, 0);
    group.add(trail, deck);
    return {
      group,
      focus: new THREE.Vector3(0, 1.9, -0.5),
      update: (t) => {
        group.position.y = 0.05 + Math.sin(t * 1.7) * 0.09;
        group.rotation.z = Math.sin(t * 1.3) * 0.03;
        group.rotation.x = Math.sin(t * 1.1 + 1) * 0.014;
        trail.scale.x = 1 + Math.sin(t * 5) * 0.04;
      },
    };
  }

  if (mode === 'taxi') {
    const pink = '#ee5a9b';
    k.box(0, 0.34, 0, 1.9, 0.62, 4.5, pink);
    k.box(0, 0.5, -2.3, 1.8, 0.4, 0.14, '#2b2f37');
    for (const s of [-1, 1]) {
      for (const z of [-0.95, 0.2, 1.35]) k.box(s * 0.82, 0.96, z, 0.1, 0.68, 0.12, pink);
      k.box(s * 0.83, 0.96, 0.2, 0.03, 0.62, 2.2, '#bcd6e2', 'glass');
      for (const z of [-1.4, 1.4]) k.bar(s * 0.88, 0.36, z, 0.36, 0.24, 'x', '#15171c', 18);
      for (const z of [-1.4, 1.4]) k.bar(s * 1, 0.36, z, 0.18, 0.04, 'x', '#cfd5d8', 12);
      k.box(s * 0.7, 0.66, -2.28, 0.4, 0.18, 0.06, '#fff6d8', 'glow');
      k.box(s * 0.7, 0.66, 2.27, 0.4, 0.16, 0.06, '#e03a2e', 'glow');
    }
    k.box(0, 1.62, 0.2, 1.7, 0.1, 2.4, pink);
    k.sign('TAXI', 0, 1.88, 0.1, 0.9, 0.3, { bg: '#ffc61a', fg: '#11141b', both: true, bright: true });
    k.box(0, 0.6, 0.95, 1.5, 0.3, 0.6, '#4a4f5a');
    seat(-0.4, 0.76, 0.75, Math.PI, true, 0.78);
    seat(0.42, 0.76, -0.4, Math.PI, false, 0.78);
    group.add(k.build());
    group.scale.setScalar(1.1);
    group.position.x = LANE;
    return {
      group,
      focus: new THREE.Vector3(LANE, 1.4, 0),
      update: (t, speed) => {
        group.position.y = Math.sin(t * 11) * 0.012 * Math.min(1, speed / 12);
        group.position.x = LANE + Math.sin(t * 0.5) * 0.3;
      },
    };
  }

  k.box(0, 0.5, 0, 2.5, 0.9, 10.5, '#f4f6f7');
  k.box(0, 1.1, 0, 2.54, 0.3, 10.54, city.ink);
  k.box(0, 2.7, 0, 2.5, 0.6, 10.5, '#f4f6f7');
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 6; i++) k.box(s * 1.2, 1.4, -5.2 + i * 1.73, 0.1, 1.3, 0.16, '#f4f6f7');
    k.box(s * 1.22, 1.4, 0, 0.04, 1.3, 10.4, '#bcd6e2', 'glass');
    for (const z of [-3.4, 3.3]) k.bar(s * 1.15, 0.5, z, 0.5, 0.35, 'x', '#15171c', 16);
  }
  seat(-0.8, 1.45, 0.6, Math.PI, true);
  for (let i = 0; i < 4; i++) seat(0.8, 1.45, -3 + i * 1.8, Math.PI);
  group.add(k.build());
  return { group, focus: new THREE.Vector3(LANE, 1.8, 0), update: (t) => void (group.position.set(LANE, Math.sin(t * 9) * 0.015, group.position.z)) };
}
