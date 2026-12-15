import * as THREE from 'three';
import type { City } from '../data/types';
import { sideOpening, type Lot, type Rect, type StreetMap, type StreetPlace } from '../utils/street';
import { bench, bus, car, farCity, pick, shophouse, streetLamp, tower, vending, woodHouse } from './buildings';
import { Kit, rng, type Palette3D } from './kit';
import { drawLandmark } from './landmarks';

export interface StreetModel {
  group: THREE.Group;
  kit: Kit;
  animate: ((t: number) => void)[];
  /** 장소 위에 떠 있는 표시. 다녀오면 사라진다. */
  markers: Map<string, THREE.Object3D>;
}

const face = (side: -1 | 1) => (side === 1 ? -Math.PI / 2 : Math.PI / 2);

/** 가로등이나 전봇대처럼 길가에 세운 것. 서로 겹치지 않게 자리를 기록한다. */
type Curb = { side: -1 | 1; z: number }[];

/** 평면도를 입체 거리로 세우고, 물건이 막는 자리를 평면도에 적어 넣는다. */
export function buildStreet(map: StreetMap, city: City, palette: Palette3D, seed: number): StreetModel {
  const k = new Kit(palette);
  const r = rng(seed * 131 + 17);
  const th = city.currency.code === 'THB';
  const animate: ((t: number) => void)[] = [];
  const { half, length, theme, zone } = map;

  ground(k, map);

  const curb: Curb = [];
  for (const lot of map.lots) fillLot(k, map, lot, r, th, curb);

  if (theme === 'airport') hall(k, map);

  if (zone) {
    const live = new THREE.Group();
    live.position.z = zone.z;
    k.at(0, 0, zone.z, 0, () => drawLandmark(zone.scene, { k, half, depth: zone.depth, r, th, live, animate }));
    k.group.add(live);
    if (palette.lit && zone.at !== 'hall') {
      // 밤의 랜드마크를 비추는 조명
      const tall = zone.at === 'end';
      const flood = new THREE.PointLight('#ffd2a0', tall ? 210 : half < 4 ? 18 : 80, tall ? 110 : 46, 1.35);
      flood.position.set(zone.at === 'left' ? -half - 3 : 0, tall ? 17 : 8, zone.z - (tall ? -4 : zone.depth / 2));
      k.group.add(flood);
    }
  }

  for (const place of map.places) drawPlace(k, map, place, city, r, th);

  // 시작점 뒤와 길 끝을 막는 건물
  if (theme !== 'airport') {
    const wide = half * 2 + 18;
    for (let x = -wide / 2 + 5; x < wide / 2; x += 10) k.at(x, 0, 15, Math.PI, () => blockFront(k, theme, r, th));
    if (map.goal) goalGate(k, map, city);
    else if (zone?.at !== 'end' && zone?.scene !== 'kaminarimon') {
      for (let x = -wide / 2 + 5; x < wide / 2; x += 10) k.at(x, 0, -length - 9, 0, () => blockFront(k, theme, r, th));
    }
    const skylineFar = zone?.at === 'end' ? zone.z - zone.depth - 30 : zone?.scene === 'kaminarimon' ? Math.min(-length - 30, zone.z - 115) : -length - 30;
    farCity(k, r, 0, -length / 2, 85, 200, 70, theme === 'park' || th ? 34 : 46, (x, z) => {
      if (Math.abs(x) < 46 && z > skylineFar && z < 45) return false;
      // 길 끝 랜드마크의 배경은 비워서 윤곽이 또렷하게 보이게 한다.
      return !(zone?.at === 'end' && Math.abs(x) < 40 && z < 0);
    });
    if (!th || theme === 'shops' || theme === 'alley') cables(k, map, curb);
  }

  map.props = propsOf(map, k.solids);
  const group = k.build();
  const markers = new Map<string, THREE.Object3D>();
  const gem = new THREE.OctahedronGeometry(0.3);
  for (const place of map.places) {
    if (place.kind === 'waypoint') continue;
    const marker = new THREE.Mesh(gem, new THREE.MeshBasicMaterial({ color: place.exit || place.kind === 'finish' ? '#ffffff' : '#ffc61a', toneMapped: false }));
    marker.position.set(place.stand.x, 2.75, place.stand.z);
    marker.scale.set(0.8, 1.25, 0.8);
    group.add(marker);
    markers.set(place.id, marker);
    animate.push((t) => {
      marker.position.y = 2.75 + Math.sin(t * 2.4 + place.z) * 0.12;
      marker.rotation.y = t * 1.6;
    });
  }
  return { group, kit: k, animate, markers };
}

/** 걸어 다니는 자리에 걸치는 것만 남기고, 더 큰 조각에 덮이는 것은 뺀다. */
function propsOf(map: StreetMap, solids: Rect[]): Rect[] {
  const touching = solids.filter((s) => map.walk.some((w) => s.x1 > w.x0 && s.x0 < w.x1 && s.z1 > w.z0 && s.z0 < w.z1));
  const size = (s: Rect) => (s.x1 - s.x0) * (s.z1 - s.z0);
  const kept: Rect[] = [];
  for (const s of touching.sort((a, b) => size(b) - size(a))) {
    if (!kept.some((o) => s.x0 >= o.x0 - 0.02 && s.x1 <= o.x1 + 0.02 && s.z0 >= o.z0 - 0.02 && s.z1 <= o.z1 + 0.02)) kept.push(s);
  }
  return kept;
}

/* ---------- 바닥 ---------- */

function ground(k: Kit, map: StreetMap) {
  const { half, length, theme, zone } = map;
  const base = { airport: '#9aa1a6', shops: '#8c8a86', alley: '#6f6a65', towers: '#9a9c9b', temple: '#b3a892', park: k.lit ? '#2f5a40' : '#79b063' }[theme];
  const canal = zone?.scene === 'canal' ? zone : null;
  const plate = (z1: number, z0: number) => k.box(0, -0.4, (z1 + z0) / 2, 560, 0.4, z1 - z0, base);
  if (canal) {
    plate(260, canal.z - 2);
    plate(canal.z - canal.depth + 2, -length - 260);
    // 물가의 축대
    for (const z of [canal.z - 2.5, canal.z - canal.depth + 2.5]) k.box(0, -3.4, z, 560, 3, 1.1, '#8f897d');
  } else plate(260, -length - 260);

  const strip = (x: number, w: number, z1: number, z0: number, y: number, color: string) => {
    if (z1 - z0 > 0.1) k.box(x, 0, (z1 + z0) / 2, w, y, z1 - z0, color);
  };
  const bridge = canal ? 2 : 0; // 다리 상판과 맞닿는 데까지 길을 깐다
  const runs: [number, number][] = zone && zone.at === 'through' && (zone.scene === 'canal' || zone.scene === 'crossing') ? [[14, zone.z - bridge], [zone.z - zone.depth + bridge, -length - 5]] : [[14, -length - 5]];
  for (const [z1, z0] of runs) {
    if (theme === 'airport') {
      strip(0, half * 2, z1, z0, 0.01, '#d9dcdb');
      for (let z = z1; z > z0; z -= 2.5) k.box(0, 0.012, z, half * 2, 0.004, 0.05, '#b4babb');
      for (let x = -half; x <= half; x += 2.5) k.box(x, 0.012, (z1 + z0) / 2, 0.05, 0.004, z1 - z0, '#b4babb');
      strip(0, 0.5, z1, z0, 0.02, '#f2c94c');
    } else if (theme === 'alley') {
      strip(0, half * 2, z1, z0, 0.01, '#7d766e');
      for (let z = z1; z > z0; z -= 0.9) {
        for (let i = -3; i <= 3; i++) {
          const shade = ['#8f877d', '#857d74', '#989085'][Math.abs((i * 5 + Math.round(z * 3)) % 3)];
          k.box(i * (half / 3.6) + (Math.round(z / 0.9) % 2 ? 0.2 : -0.2), 0.012, z, half / 3.8, 0.015, 0.82, shade);
        }
      }
    } else if (theme === 'temple' || theme === 'park') {
      strip(0, half * 2, z1, z0, 0.01, theme === 'park' ? '#d2bf99' : '#c9bfac');
      if (theme === 'temple') {
        for (let z = z1; z > z0; z -= 1.6) k.box(0, 0.012, z, half * 2, 0.006, 0.06, '#a89d89');
        strip(0, 3.4, z1, z0, 0.02, '#ddd5c5');
      } else for (const s of [-1, 1]) strip(s * (half - 0.15), 0.3, z1, z0, 0.14, '#a39a88');
    } else {
      // 차도를 막은 보행자 거리: 가운데 돌길, 양옆 보도
      const walk = theme === 'towers' ? 2.6 : 1.9;
      strip(0, half * 2, z1, z0, 0.01, theme === 'towers' ? '#50555e' : '#97928a');
      for (const s of [-1, 1]) {
        strip(s * (half - walk / 2), walk, z1, z0, 0.02, '#c3bdb1');
        strip(s * (half - walk), 0.16, z1, z0, 0.03, '#e3dfd4');
        for (let z = z1; z > z0; z -= 1.2) k.box(s * (half - walk / 2), 0.022, z, walk, 0.004, 0.04, '#a39d91');
      }
      if (theme === 'towers') for (let z = z1 - 2; z > z0; z -= 5) k.box(0, 0.012, z, 0.16, 0.006, 2.4, '#eceeea');
      else for (let z = z1; z > z0; z -= 1.5) k.box(0, 0.012, z, (half - walk) * 2, 0.005, 0.05, '#837e76');
    }
  }
}

/* ---------- 빈 터 채우기 ---------- */

function blockFront(k: Kit, theme: StreetMap['theme'], r: () => number, th: boolean) {
  if (theme === 'alley') woodHouse(k, 10, r, th);
  else if (theme === 'towers') tower(k, 10, r, 24 + r() * 12);
  else if (theme === 'park') for (let i = 0; i < 3; i++) k.tree(-3.5 + i * 3.5, -1 - r() * 3, 7 + r() * 3, k.lit ? '#2c5d46' : '#4f9a58');
  else shophouse(k, 10, r, th);
}

function fillLot(k: Kit, map: StreetMap, lot: Lot, r: () => number, th: boolean, curb: Curb) {
  const { theme, half } = map;
  if (theme === 'airport') return;
  const span = lot.z1 - lot.z0;
  const ideal = { shops: 7.5, alley: 5, towers: 15, temple: 5.5, park: 5 }[theme];
  const n = Math.max(1, Math.round(span / ideal));
  const w = span / n;
  const leaves = k.lit ? ['#2c5d46', '#25523f', '#35694b'] : ['#4f9a58', '#418a52', '#6aab57'];

  for (let i = 0; i < n; i++) {
    const z = lot.z1 - w * (i + 0.5);
    k.at(lot.side * half, 0, z, face(lot.side), () => {
      if (theme === 'alley') return woodHouse(k, w, r, th);
      if (theme === 'shops') return shophouse(k, w, r, th, w < 4 ? 2 : undefined);
      if (theme === 'towers') {
        tower(k, w, r);
        if (w > 11) k.tree(-w * 0.3, 1.5, 4.8 + r() * 1, pick(leaves, r));
        return;
      }
      if (theme === 'park') {
        k.box(0, 0, -0.5, w, 0.75, 0.9, pick(leaves, r));
        k.tree((r() - 0.5) * w * 0.4, -3 - r() * 2, 7 + r() * 4, pick(leaves, r));
        k.tree((r() - 0.5) * w, -8 - r() * 4, 8 + r() * 4, pick(leaves, r));
        if (i % 3 === 1) bench(k, 0, 0.55, 0);
        return;
      }
      if (th) {
        // 사원 담장
        k.box(0, 0, -0.5, w, 2.6, 0.6, '#f4efe3');
        k.box(0, 0, -0.42, w, 0.5, 0.7, '#c9a65a');
        k.box(0, 2.6, -0.5, w, 0.22, 1, '#b5482e');
        k.box(-w / 2, 0, -0.5, 0.7, 3.2, 0.9, '#f4efe3');
        k.taper(-w / 2, 3.2, -0.5, 0.1, 0.9, 1.2, '#e2ac3a');
        k.tree((r() - 0.5) * w * 0.5, -4, 7 + r() * 3, pick(leaves, r));
        return;
      }
      stall(k, w, r, i);
      k.tree((r() - 0.5) * w * 0.5, -9, 8 + r() * 3, pick(leaves, r));
    });
  }

  // 길가 소품. 기둥은 차양과 발코니를 뚫지 않도록 건물과 건물 사이에 세운다.
  const posts = (gap: number) => {
    const list: number[] = [];
    for (let i = 0; i <= n; i++) {
      const z = lot.z1 - w * i + (i === 0 ? -0.15 : i === n ? 0.15 : 0);
      if (z > 8 || map.blocks.some((b) => z > b.z0 - 0.3 && z < b.z1 + 0.3 && Math.abs(lot.side * half - (b.x0 + b.x1) / 2) < 2) || curb.some((c) => c.side === lot.side && Math.abs(c.z - z) < gap)) continue;
      list.push(z);
      curb.push({ side: lot.side, z });
    }
    return list;
  };
  if (theme === 'shops' || theme === 'towers') {
    for (const z of posts(10)) streetLamp(k, lot.side * (half - 0.35), z, (-lot.side) as 1 | -1);
    if (theme === 'shops' && span > 5 && !th) vending(k, lot.side * (half - 0.45), lot.z1 - w * Math.floor(n / 2) - 0.95, face(lot.side), pick(['#d8352a', '#f4f6f7', '#2c62b5'], r));
    if (theme === 'towers' && span > 10) car(k, lot.side * (half - 3.8), lot.z1 - span * 0.6, lot.side === 1 ? 0 : Math.PI, pick(['#e8eaeb', '#2b2f37', '#8c1f26', '#3b5f8f'], r));
  } else if (theme === 'temple' || theme === 'park') {
    // 나카미세의 등은 가게 처마보다 앞에 선다.
    const x = lot.side * (half - (theme === 'temple' && !th ? 1.3 : 0.4));
    for (const z of posts(9)) {
      k.cyl(x, 0, z, 0.08, 0.12, 2.7, '#4a4038', 8);
      k.box(x, 2.7, z, 0.42, 0.5, 0.42, k.lit ? '#ffdf9e' : '#efe6d0', k.lit ? 'glow' : 'solid');
      k.taper(x, 3.2, z, 0.1, 0.7, 0.3, '#4a4038');
      k.lamp(x, 2.9, z, '#ffc980', 1, 3.2);
    }
  }
}

/** 나카미세 거리의 작은 가게 */
function stall(k: Kit, w: number, r: () => number, i: number) {
  const red = i % 2 ? '#c23a24' : '#2f7f68';
  const inner = w - 0.12;
  k.box(0, 0, -2, inner, 3.1, 4, '#e9dfcc');
  k.box(0, 0.8, 0.02, inner - 0.5, 1.8, 0.1, k.lit ? '#ffd796' : '#8f7a5e', k.lit ? 'glow' : 'solid');
  k.box(0, 0, 0.35, inner - 0.5, 0.85, 0.7, '#7a5337');
  for (let j = 0; j < 9; j++) k.box(-inner * 0.4 + j * (inner * 0.1), 0.85, 0.4, 0.34, 0.16 + r() * 0.2, 0.4, pick(['#e8c15a', '#c8402e', '#f4efe4', '#3f7f76', '#d98aa0'], r));
  k.box(0, 2.7, 0.5, inner, 0.5, 0.14, red);
  k.gable(0, 3.1, -1.6, inner + 0.1, 1.5, 5, i % 2 ? '#5b6670' : '#4a6a5c');
  k.sign(pick(['人形焼', 'せんべい', '扇子', '雷おこし', '和紙', '団子', '手拭'], r), 0, 3.35, 1, Math.min(2.6, inner * 0.6), 0.6, { bg: '#f6efdd', fg: '#2a1a12', border: red });
  k.lantern(inner * 0.38, 2.35, 0.85, 0.22, '#e8432a', true);
}

/** 전봇대와 처진 전깃줄, 골목 위의 등 */
function cables(k: Kit, map: StreetMap, curb: Curb) {
  const { half, length, theme, zone } = map;
  if (theme === 'alley') {
    for (let z = 2; z > -length; z -= 5.5) {
      k.wire([-half, 4.4, z], [half, 4.4, z - 1.2], 0.5);
      for (const u of [0.3, 0.7]) k.lantern(-half + half * 2 * u, 4.02, z - 1.2 * u, 0.2, '#e8432a', u === 0.3);
    }
    return;
  }
  if (theme !== 'shops') return;
  // 전봇대는 가게 앞이나 역 입구를 가리지 않게 건물 사이에만 세운다.
  const walled = (side: -1 | 1, z: number) => map.lots.some((l) => l.side === side && z < l.z1 - 0.1 && z > l.z0 + 0.1);
  const ideal = 7.5;
  const gaps = map.lots
    .filter((l) => l.side === 1)
    .flatMap((l) => {
      const n = Math.max(1, Math.round((l.z1 - l.z0) / ideal));
      return Array.from({ length: n + 1 }, (_, i) => l.z1 - ((l.z1 - l.z0) / n) * i + (i === 0 ? -0.2 : i === n ? 0.2 : 0));
    })
    .filter((z) => z < 8 && z > -length && !curb.some((c) => c.side === 1 && Math.abs(c.z - z) < 1));
  const blocked = (z: number) => zone?.at === 'through' && z < zone.z && z > zone.z - zone.depth;
  let prev: number | null = null;
  for (const z of gaps) {
    if (prev !== null && prev - z < 13) continue;
    if (prev !== null && (prev - z > 34 || (zone?.at === 'through' && prev >= zone.z && z <= zone.z - zone.depth) || blocked(z))) prev = null;
    if (blocked(z)) continue;
    const x = half - 0.25;
    k.cyl(x, 0, z, 0.13, 0.19, 9.4, '#8b867d', 8);
    k.box(x, 8.5, z, 1.9, 0.12, 0.12, '#59554e');
    k.box(x, 7.7, z, 1.4, 0.12, 0.12, '#59554e');
    k.cyl(x - 0.4, 6.5, z, 0.26, 0.26, 0.85, '#777d80', 10);
    if (prev !== null) {
      for (const [dx, y] of [[-0.8, 8.65], [0.1, 8.65], [0.8, 8.65], [-0.5, 7.85], [0.5, 7.85], [0, 7.1]]) k.wire([x + dx, y, prev], [x + dx, y, z], 0.55);
    }
    if (walled(-1, z - 5)) k.wire([x, 7.6, z], [-half, 6.3, z - 5], 0.5);
    if (walled(-1, z + 4)) k.wire([x, 8.5, z], [-half, 6.4, z + 4], 0.6);
    prev = z;
  }
}

/* ---------- 공항 ---------- */

function hall(k: Kit, map: StreetMap) {
  const { half, length } = map;
  const z1 = 13;
  const z0 = -length - 6;
  const mid = (z1 + z0) / 2;
  const H = 9;
  const white = k.lit ? '#c9cfd6' : '#eef1f1';
  // 왼쪽은 활주로가 보이는 유리벽
  const leftGaps = map.places.filter((p) => p.side === -1);
  const doorway = (z: number, room = 0.2) => leftGaps.some((p) => Math.abs(p.z - z) < p.width / 2 + room);
  for (const [a, b] of spans(z1, z0, leftGaps.map((p) => [p.z + p.width / 2, p.z - p.width / 2]))) {
    k.box(-half - 0.2, 0.1, (a + b) / 2, 0.12, H, a - b, k.lit ? '#3d5a86' : '#cfe8f2', 'glass');
    for (const y of [2.6, 5.4]) k.box(-half - 0.2, y, (a + b) / 2, 0.2, 0.12, a - b, white);
    for (const z of [a, b]) k.box(-half - 0.2, 0, z, 0.35, H, 0.35, white);
  }
  for (let z = z1; z >= z0; z -= 4) {
    if (!doorway(z)) k.box(-half - 0.2, 0, z, 0.35, H, 0.35, white);
    // 나무처럼 갈라지는 지붕 기둥
    if (Math.round((z1 - z) / 4) % 3 === 1 && !doorway(z, 1)) for (const dx of [2.5, 6]) k.beam([-half, 3.5, z], [-half + dx, H, z], 0.24, white);
    k.beam([-half - 0.2, H, z], [0, H + 2, z], 0.3, white);
    k.beam([0, H + 2, z], [half + 0.4, H, z], 0.3, white);
  }
  for (const s of [-1, 1]) k.box(s * half * 0.5, H + 1.05, mid, half + 0.6, 0.18, z1 - z0, '#e3d3b6', 'solid', [0, 0, -s * 0.197]);
  // 오른쪽 벽: 출구를 뺀 나머지
  const gaps = map.places.filter((p) => p.side === 1).map((p) => [p.z + p.width / 2, p.z - p.width / 2]);
  wallRun(k, half, z1, z0, gaps, H, white);
  for (const p of leftGaps) k.box(-half - 0.3, 7, p.z, 0.4, H - 7, p.width, white);
  k.box(0, 0, z1, half * 2 + 1, H + 2, 0.4, white);
  k.box(0, 0, z0, half * 2 + 1, H + 2, 0.4, white);
  k.sign('환영합니다  ようこそ  WELCOME', 0, 5.6, z0 + 0.3, 13, 1.6, { bg: '#11141b', fg: '#ffc61a', bright: true });

  // 매달린 출도착 안내판
  for (const z of [-10, -length + 6]) {
    for (const x of [-3.4, 3.4]) k.beam([x, 5.8, z], [x, H + 1.2, z], 0.07, '#59616b');
    k.box(0, 3.9, z, 8, 2, 0.35, '#11141b');
    const rows = ['도착  ICN  제로항공   착륙', '도착  PUS  제로항공   정시', '도착  CJU  제로항공   정시'];
    rows.forEach((t, i) => k.sign(t, 0, 5.5 - i * 0.6, z + 0.2, 7.4, 0.5, { bg: '#11141b', fg: i === 0 ? '#ffc61a' : '#f4f6f7', bright: true }));
  }
  // 의자와 수하물
  for (let i = 0; i < 3; i++) {
    const z = -4 - i * 8;
    if (leftGaps.some((p) => Math.abs(p.z - z) < p.width / 2 + 2.4)) continue; // 가게 앞은 비워 둔다
    k.box(-half + 2.4, 0.35, z, 0.6, 0.1, 4, '#2c5f8f');
    k.box(-half + 2.1, 0.5, z, 0.1, 0.6, 4, '#2c5f8f');
    for (const dz of [-1.6, 1.6]) k.box(-half + 2.4, 0, z + dz, 0.5, 0.36, 0.1, '#777f86');
  }
  for (const [x, z, c] of [[-half + 3.3, -5, '#c8402e'], [-half + 3.4, -12.6, '#2f7f68'], [half - 1.2, 1.5, '#f0b429']] as const) {
    k.box(x, 0.08, z, 0.5, 0.75, 0.3, c);
    k.box(x, 0.83, z, 0.24, 0.35, 0.04, '#777f86');
  }
  for (let z = 6; z > z0; z -= 9) k.lamp(0, 6, z, '#fff0d6', 1.5, 0);
}

/** z1에서 z0까지에서 gaps를 뺀 나머지 구간 */
function spans(z1: number, z0: number, gaps: number[][]): [number, number][] {
  let cursor = z1;
  const runs: [number, number][] = [];
  for (const [near, far] of [...gaps].sort((a, b) => b[0] - a[0])) {
    if (cursor > near) runs.push([cursor, near]);
    cursor = far;
  }
  if (cursor > z0) runs.push([cursor, z0]);
  return runs;
}

function wallRun(k: Kit, x: number, z1: number, z0: number, gaps: number[][], H: number, color: string) {
  for (const [a, b] of spans(z1, z0, gaps)) {
    k.box(x + 0.3, 0, (a + b) / 2, 0.4, H, a - b, color);
    k.box(x + 0.05, 0, (a + b) / 2, 0.1, 1.1, a - b, '#8f979c');
    for (let z = a - 2.4; z > b + 1.5; z -= 4.4) {
      k.at(x + 0.08, 0, z, -Math.PI / 2, () => {
        k.box(0, 1.5, 0, 3.4, 2.1, 0.1, '#20242c');
        k.box(0, 1.6, 0.04, 3.2, 1.9, 0.08, ['#2f7fb5', '#e08a3a', '#2d8f6f', '#b8405a'][Math.abs(Math.round(z)) % 4], k.lit ? 'glow' : 'solid');
        k.ball(0.7, 2.4, 0.1, 0.42, '#fff3cf', [1, 1, 0.1], k.lit ? 'glow' : 'solid');
        k.box(-0.4, 1.6, 0.1, 2, 0.6, 0.05, '#f4efe4', 'solid');
      });
    }
  }
  for (const [near, far] of gaps) k.box(x + 0.3, 5.6, (near + far) / 2, 0.4, H - 5.6, near - far, color);
}

/* ---------- 들를 수 있는 장소 ---------- */

/** 걸어오는 사람에게 정면으로 보이도록 벽에서 튀어나온 간판 */
function bladeSign(k: Kit, label: string, y: number, bg: string, fg: string, narrow: boolean) {
  const w = Math.min(narrow ? 1.7 : 3.6, Math.max(1.5, [...label].length * 0.42 + 0.5));
  const h = narrow ? 0.5 : 0.78;
  k.sign(label, 0, y, w / 2 + 0.1, w, h, { bg, fg, both: true, bright: true }, Math.PI / 2);
  k.beam([0, y + h / 2 + 0.05, 0], [0, y + h / 2 + 0.05, w + 0.1], 0.06, '#2a2d35');
}

function drawPlace(k: Kit, map: StreetMap, place: StreetPlace, city: City, r: () => number, th: boolean) {
  const narrow = map.theme === 'alley';
  if (place.kind === 'waypoint') {
    const x = place.side * (map.half - 0.5);
    k.cyl(x, 0, place.z, 0.07, 0.09, 3.6, '#59616b', 8);
    const w = Math.min(narrow ? 2.4 : 4.4, [...place.label].length * 0.46 + 0.7);
    k.sign(place.label, x - place.side * (w / 2 - 0.2), 3.2, place.z, w, 0.8, { bg: city.ink, both: true, bright: true });
    k.lamp(x - place.side, 3.4, place.z + 1, '#ffffff', 0.6, 0);
    return;
  }
  k.at(place.x, 0, place.z, face(place.side), () => {
    switch (place.kind) {
      case 'shop':
        return shop(k, place, city, r, narrow, th);
      case 'view':
        return pocket(k, place, r, narrow);
      case 'alley':
        return alleyMouth(k, r, th);
      case 'finish':
        return busStop(k, place);
      case 'exit':
        return exitArt(k, place, city, r, th, narrow);
    }
  });
}

function shop(k: Kit, place: StreetPlace, city: City, r: () => number, narrow: boolean, th: boolean) {
  const w = place.width - 0.2;
  const accent = pick([city.ink, '#1d6f8f', '#c77d12', '#7d4a8f', '#2d7f5b'], r);
  const h = narrow ? 5.4 : 7.2;
  k.box(0, 0, -4, w, h, 8, th ? '#f0dfc0' : '#efe6d4');
  k.box(0, h, -4, w + 0.4, 0.4, 8.4, '#4a4038');
  // 안이 들여다보이는 밝은 가게
  k.box(0, 0, 0.03, w - 0.6, 3, 0.1, '#3d2c22');
  k.box(0, 0.1, 0.08, w - 1, 2.7, 0.1, k.lit ? '#ffd58c' : '#f3dcae', k.lit ? 'glow' : 'solid');
  for (const x of [-w * 0.3, 0, w * 0.3]) k.box(x, 1.7, 0.16, w * 0.2, 0.07, 0.2, '#6a4630');
  for (let i = 0; i < 12; i++) k.box(-w * 0.38 + i * (w * 0.07), 1.77, 0.18, 0.16, 0.22 + r() * 0.2, 0.14, pick(['#c8402e', '#2f7f68', '#e8b84a', '#f6f1e6', '#5a86b5'], r));
  // 손님을 맞는 진열대
  k.box(-w * 0.16, 0, 0.75, w * 0.5, 0.9, 0.7, '#6a4630');
  k.box(-w * 0.16, 0.9, 0.75, w * 0.52, 0.08, 0.8, '#8a6244');
  for (let i = 0; i < 9; i++) k.ball(-w * 0.38 + i * (w * 0.055), 1.08, 0.75, 0.14, pick(['#d94a2e', '#f0b429', '#6fa84f', '#e8c9a0'], r), [1, 0.85, 1], 'solid', true);
  k.box(w * 0.3, 0.05, 0.14, 1.5, 2.5, 0.1, '#6a4630');
  k.box(w * 0.3, 0.5, 0.2, 1.1, 1.8, 0.08, k.lit ? '#ffe9bd' : '#a7c3cf', k.lit ? 'glow' : 'solid');
  // 차양
  for (let i = 0; i < 12; i++) k.box(-w * 0.46 + (w * 0.92 * (i + 0.5)) / 12, 2.85, 0.85, (w * 0.92) / 12, 0.07, 1.7, i % 2 ? '#fbf7ec' : accent, 'solid', [0.3, 0, 0]);
  // 좁은 골목에서는 옆으로 튀어나온 간판과 겹치지 않게 줄인다.
  k.sign(place.label, narrow ? w * 0.08 : 0, 3.95, 0.12, narrow ? w * 0.7 : w - 0.8, 1.1, { bg: accent, bright: true });
  if (place.sub) k.sign(place.sub, w * 0.3, 2.35, 0.34, 1.35, 0.5, { bg: '#fffaf0', fg: '#1a2126', border: accent });
  for (const x of [-w * 0.25, w * 0.25]) k.window(x, h - 2.1, 0.04, 1.7, 1.3, true);
  for (const x of [-w * 0.42, w * 0.42]) k.lantern(x, 2.2, 1.5, 0.24, '#e8432a', true);
  k.at(-w * 0.36, 0, 0, 0, () => bladeSign(k, place.label, narrow ? 3.6 : 5.2, accent, '#ffffff', narrow));
}

function pocket(k: Kit, place: StreetPlace, r: () => number, narrow: boolean) {
  const w = place.width - 0.2;
  const leaves = k.lit ? ['#2c5d46', '#35694b'] : ['#4f9a58', '#6aab57'];
  k.box(0, 0.01, -3, w, 0.06, 6, k.lit ? '#2f5a40' : '#83b86c');
  k.box(0, 0.02, -1.3, 4.6, 0.08, 2.6, '#cfc5b1');
  k.box(0, 0, -6.3, w, 4, 0.4, '#b7a68c');
  for (let i = 0; i < 6; i++) k.ball(-w * 0.4 + i * (w * 0.16), 0.7, -5.4, 0.9, pick(leaves, r), [1, 0.9, 0.8], 'solid', true);
  k.tree(-w * 0.34, -3.6, 5.4, leaves[0]);
  if (!narrow) k.tree(w * 0.36, -4, 6.2, leaves[1]);
  bench(k, 0, -1.5, 0);
  for (let i = 0; i < 12; i++) k.ball(-w * 0.45 + r() * w * 0.9, 0.22, -2.9 - r() * 1.6, 0.11, pick(['#f4c6d6', '#f0b429', '#ffffff', '#d8583a'], r), [1, 1, 1], 'solid', true);
  for (const x of [w * 0.34]) {
    k.cyl(x, 0, -0.5, 0.06, 0.08, 2.9, '#4a4038', 8);
    k.ball(x, 3, -0.5, 0.24, '#fff0cc', [1, 1, 1], k.lit ? 'glow' : 'solid');
    k.lamp(x, 3, -0.5, '#ffe0aa', 1.2, 3.2);
  }
  k.at(-w * 0.42, 0, 0, 0, () => {
    k.cyl(0, 0, 0, 0.07, 0.09, narrow ? 3.7 : 4.2, '#4a4038', 8);
    bladeSign(k, place.label, narrow ? 3.3 : 3.6, '#2d6b4f', '#ffffff', narrow);
  });
}

function alleyMouth(k: Kit, r: () => number, th: boolean) {
  // 안쪽으로 휘어 사라지는 좁은 길
  k.box(0, 0.015, -8, 3.2, 0.02, 16, '#6f665e');
  for (const s of [-1, 1]) {
    k.box(s * 1.9, 0, -8, 0.8, 5.2, 16, '#4c362c');
    k.box(s * 1.5, 2.7, -8, 0.5, 0.1, 16, '#3d4047');
    for (let i = 0; i < 5; i++) {
      const z = -1.8 - i * 3;
      k.box(s * 1.48, 0.2, z, 0.06, 2, 1.7, k.lit || i > 0 ? '#ffc070' : '#caa06a', k.lit ? 'glow' : 'solid');
      for (let j = 0; j < 5; j++) k.box(s * 1.44, 0.2, z - 0.7 + j * 0.35, 0.05, 2, 0.04, '#33241b');
      k.lantern(s * 1.15, 2.35, z + 1.2, 0.2, '#e8432a', i % 2 === 0);
    }
  }
  k.at(-1, 0, -16, 0.2, () => woodHouse(k, 6, r, th));
  k.lamp(0, 2.4, -5, '#ff9a50', 1.8, 5);
  k.box(0, 3.5, 0.1, 4.2, 0.35, 0.4, '#3a231b');
  k.sign('골목', 0, 4.05, 0.15, 2.2, 0.85, { bg: '#5a1f1a', fg: '#ffd9a8', border: '#ffd9a8', bright: true });
  k.at(-1.9, 0, 0, 0, () => bladeSign(k, '골목', 4.6, '#5a1f1a', '#ffd9a8', true));
}

function busStop(k: Kit, place: StreetPlace) {
  k.box(0, 0.01, -3.4, place.width, 0.03, 6.8, '#565b64');
  bus(k, 0, -2.6, Math.PI / 2, '#ffc61a');
  k.at(-5.2, 0, 0.2, 0, () => {
    k.cyl(0, 0, 0, 0.07, 0.09, 4, '#59616b', 8);
    bladeSign(k, place.label, 3.6, '#11141b', '#ffc61a', false);
  });
  k.box(0, 0, -7, place.width, 3.2, 0.3, '#c9cdce');
  k.lamp(0, 3.6, 0.5, '#ffe0b0', 1.4, 0);
}

function exitArt(k: Kit, place: StreetPlace, city: City, r: () => number, th: boolean, narrow: boolean) {
  const w = place.width - 0.1;
  const mode = place.exit!.leg.mode;
  if (mode === 'walk') {
    const gap = sideOpening(place);
    k.box(0, 0.015, -9, gap, 0.02, 18, '#97928a');
    for (const s of [-1, 1]) {
      const cw = (w - gap) / 2;
      k.box(s * (gap / 2 + cw / 2), 0, -9, cw, 7, 18, s > 0 ? '#b9a790' : '#8f9aa3');
      for (let i = 0; i < 4; i++) for (const y of [1, 4]) k.box(s * (gap / 2 + 0.02), y, -2.5 - i * 4, 0.08, 1.6, 1.5, k.lit ? '#ffd48a' : '#8fb7cf', k.lit ? 'glow' : 'solid');
    }
    k.at(0, 0, -19, 0, () => shophouse(k, gap + 3, r, th, 3));
    k.at(-gap / 2 - 0.5, 0, 0.2, 0, () => {
      k.cyl(0, 0, 0, 0.07, 0.09, 4.2, '#59616b', 8);
      bladeSign(k, place.label, 3.6, '#1c5f8f', '#ffffff', narrow);
    });
    k.sign('→', gap / 2 + 0.9, 2.4, 0.12, 1.2, 1.2, { bg: '#1c5f8f', bright: true });
    k.lamp(0, 3, 0.5, '#ffe0b0', 1, 0);
    return;
  }
  if (mode === 'taxi') {
    k.box(0, 0.01, -3, w, 0.03, 6, '#565b64');
    for (let i = 0; i < 2; i++) car(k, -2 + i * 4.6, -1.8, Math.PI / 2, i ? '#e7d23a' : '#ee5a9b', true);
    for (const x of [-4, 4]) k.cyl(x, 0, 0, 0.08, 0.1, 3.4, '#59616b', 8);
    k.box(0, 3.4, -1.2, w, 0.16, 3.2, '#dfe4e6');
    k.sign(place.label, 0, 4.1, 0.1, 5, 0.95, { bg: '#ee5a9b', bright: true });
    k.box(0, 0, -6, w, 4, 0.3, '#c9cdce');
    k.lamp(0, 3, 0, '#ffe9c4', 1.4, 0);
    k.at(-4, 0, 0, 0, () => bladeSign(k, place.label, 3.9, '#ee5a9b', '#ffffff', false));
    return;
  }
  if (mode === 'boat') {
    k.box(0, 0.02, -16, w + 26, 0.05, 26, k.lit ? '#1b2f55' : '#7d9a86');
    k.box(0, 0.06, -2.6, 4.4, 0.22, 5.2, '#8d6a48');
    for (let z = -0.4; z > -5; z -= 0.5) k.box(0, 0.28, z, 4.4, 0.02, 0.05, '#5e4530');
    for (const s of [-1, 1]) for (const z of [-0.3, -2.6, -5]) k.cyl(s * 2.2, 0, z, 0.12, 0.14, 1.5, '#5e4530', 8);
    k.at(0, 0.1, -7.4, 0, () => {
      k.box(0, 0.1, 0, 10, 0.8, 2.6, '#8c4a2a');
      k.taper(5.8, 0.1, 0, 0.6, 2.4, 1.3, '#8c4a2a');
      for (const x of [-4, -1.3, 1.3, 4]) for (const dz of [-1.1, 1.1]) k.box(x, 0.9, dz, 0.1, 1.9, 0.1, '#e8e2d4');
      k.box(0, 2.8, 0, 9.4, 0.14, 2.9, '#2f9a8a');
      for (const x of [-3, -1, 1, 3]) k.box(x, 0.9, 0, 0.6, 0.4, 2, '#c97f10');
    });
    for (const s of [-1, 1]) k.box(s * 3.7, 0, -0.2, 2.2, 1, 0.2, '#e8e2d4');
    for (const x of [-2.3, 2.3]) k.cyl(x, 0, 0.1, 0.1, 0.12, 4.2, '#5e4530', 8);
    k.sign(place.label, 0, 3.8, 0.15, 4.8, 0.95, { bg: '#0b7a5c', bright: true });
    k.lamp(0, 3, 0, '#ffd9a0', 1.4, 4);
    k.at(-2.4, 0, 0, 0, () => bladeSign(k, place.label, 4.8, '#0b7a5c', '#ffffff', false));
    return;
  }
  // 역 입구: 아래로 이어지는 계단과 개찰구
  const h = narrow ? 5.6 : 7;
  k.box(0, 4.2, -5, w, h - 4.2, 10, '#dde1e2');
  for (const s of [-1, 1]) k.box(s * (w / 2 - 0.5), 0, -5, 1, 4.2, 10, '#dde1e2');
  k.box(0, 0, -10, w, 4.2, 0.4, '#aab2b6');
  k.box(0, 0.02, -5, w - 2, 0.04, 10, '#b8bcbd');
  k.box(0, 4.1, -5, w - 2, 0.1, 9.6, k.lit ? '#fff0cf' : '#f4f4ee', k.lit ? 'glow' : 'solid');
  for (let i = 0; i < 4; i++) {
    const x = -2.4 + i * 1.6;
    k.box(x, 0, -3.4, 0.35, 1, 1.9, '#e6e9ea');
    k.box(x, 1, -3.4, 0.35, 0.06, 1.9, city.ink);
    k.box(x + 0.16, 1.07, -2.8, 0.26, 0.03, 0.3, '#3fd08a', 'glow');
  }
  for (let i = 0; i < 10; i++) k.box(0, i * 0.3, -6 - i * 0.36, w - 3.2, 0.3, 0.4, i % 2 ? '#8f989d' : '#a4acb0');
  k.sign(`${place.exit!.leg.toStop} 방면`, 0, 3.45, -5.8, 4.4, 0.6, { bg: '#11141b', bright: true });
  k.sign(place.label, 0, 5, 0.1, w - 0.8, 1.15, { bg: '#11141b', bright: true });
  k.box(0, 4.25, 0.12, w - 0.6, 0.14, 0.14, city.ink, 'glow');
  if (place.sub) k.sign(place.sub, w / 2 - 0.5, 2, 0.1, 0.9, 0.36, { bg: '#ffc61a', fg: '#11141b' });
  k.lamp(0, 3.4, -1.5, '#fff0d4', 1.8, 0);
  k.at(-w * 0.44, 0, 0, 0, () => bladeSign(k, place.label, narrow ? 3.7 : 5.9, '#11141b', '#ffc61a', narrow));
}

/** 걸어온 길의 끝. 문을 지나면 목적지다. */
function goalGate(k: Kit, map: StreetMap, city: City) {
  const { half, length } = map;
  const z = -length;
  for (const s of [-1, 1]) {
    k.box(s * (half - 0.2), 0, z, 0.6, 5.2, 0.6, city.ink);
    k.lantern(s * (half - 0.9), 3.7, z + 0.3, 0.3, '#e8432a', true);
  }
  k.box(0, 5, z, half * 2 + 0.8, 0.5, 0.7, city.ink);
  k.sign(map.goal!, 0, 4.3, z + 0.1, Math.min(half * 2 - 1.4, 7), 1.25, { bg: city.ink, fg: '#ffffff', border: '#ffc61a', bright: true });
  k.lamp(0, 3.4, z + 1.5, '#ffd9a0', 1.6, 6);
}
