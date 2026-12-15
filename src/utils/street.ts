import { activitiesOf, choiceCost, exitsOf, mainLeg, type City, type Exit, type Leg, type SceneId, type Spot } from '../data/destinations';
import { money } from './format';

/**
 * 걸어 다니는 거리의 평면도. 단위는 미터, 거리는 z=0에서 -z 방향으로 뻗는다.
 * 그림(three)과 분리된 순수 계산이라 테스트에서 실제로 걸어 볼 수 있다.
 */

export type StreetTheme = 'airport' | 'shops' | 'alley' | 'towers' | 'temple' | 'park';
export type PlaceKind = 'shop' | 'view' | 'alley' | 'exit' | 'finish' | 'waypoint';

export interface Point {
  x: number;
  z: number;
}

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface StreetPlace extends Point {
  id: string;
  kind: PlaceKind;
  /** -1 왼쪽, 1 오른쪽 */
  side: -1 | 1;
  width: number;
  label: string;
  /** 간판 아래 작은 글씨(가격) */
  sub?: string;
  choiceId?: string;
  exit?: Exit;
  /** 이 장소를 이용하려고 서는 자리 */
  stand: Point;
}

/** 건물이나 나무로 채울 길가의 빈 터 */
export interface Lot {
  side: -1 | 1;
  z0: number;
  z1: number;
}

/** through: 거리가 통과한다, left: 왼쪽에 트인 공간이 있다, end: 길 끝에 우뚝 서 있다, hall: 거리 전체가 건물 안이다 */
export type LandmarkAt = 'through' | 'left' | 'end' | 'hall';

export interface Zone {
  scene: SceneId;
  at: LandmarkAt;
  /** 구역이 시작되는 위치. 여기서 -z 쪽으로 depth만큼 차지한다. */
  z: number;
  depth: number;
  /** left일 때 왼쪽으로 트인 깊이 */
  open: number;
}

export interface StreetMap {
  theme: StreetTheme;
  half: number;
  length: number;
  start: Point;
  zone: Zone | null;
  walk: Rect[];
  blocks: Rect[];
  /** 길에 놓인 물건(진열대, 자판기, 차 등)이 막는 자리. 거리를 그릴 때 모양에서 얻는다. */
  props?: Rect[];
  lots: Lot[];
  places: StreetPlace[];
  /** 도보 구간의 끝에 적히는 목적지 이름 */
  goal: string | null;
}

export const BODY = 0.42;
/** 물건 옆은 벽보다 바짝 붙어 지나갈 수 있다. */
const PROP_BODY = 0.34;
export const REACH = 4.2;

const THEMES: Record<SceneId, StreetTheme> = {
  airport: 'airport',
  market: 'shops',
  canal: 'shops',
  alley: 'alley',
  shops: 'shops',
  tsutenkaku: 'shops',
  umedaSky: 'towers',
  kaminarimon: 'temple',
  crossing: 'shops',
  skyscrapers: 'towers',
  chedi: 'temple',
  prang: 'temple',
  chinatown: 'shops',
  park: 'park',
  pixelTower: 'towers',
};

const HALF: Record<StreetTheme, number> = { airport: 10, shops: 6, alley: 2.8, towers: 8, temple: 7, park: 5 };

export const LANDMARKS: Record<SceneId, { at: LandmarkAt; depth: number; open: number }> = {
  airport: { at: 'hall', depth: 0, open: 0 },
  market: { at: 'through', depth: 32, open: 0 },
  canal: { at: 'through', depth: 24, open: 0 },
  alley: { at: 'left', depth: 8, open: 5 },
  shops: { at: 'left', depth: 16, open: 12 },
  tsutenkaku: { at: 'end', depth: 24, open: 0 },
  umedaSky: { at: 'end', depth: 46, open: 0 },
  kaminarimon: { at: 'through', depth: 10, open: 0 },
  crossing: { at: 'through', depth: 28, open: 0 },
  skyscrapers: { at: 'end', depth: 52, open: 0 },
  chedi: { at: 'left', depth: 32, open: 28 },
  prang: { at: 'end', depth: 44, open: 0 },
  chinatown: { at: 'through', depth: 10, open: 0 },
  park: { at: 'left', depth: 46, open: 4.1 },
  pixelTower: { at: 'end', depth: 48, open: 0 },
};

/** 왓 포의 탑 네 기가 선 자리(길 가장자리와 구역 시작점 기준). 그림도 같은 값을 쓴다. */
export const CHEDIS: Point[] = [
  { x: -7, z: -8 },
  { x: -20, z: -8 },
  { x: -7, z: -24 },
  { x: -20, z: -24 },
];
const CHEDI_SIZE = 7.4;

/** 거리가 통과하거나 옆으로 트인 랜드마크가 막는 자리 */
function zoneBlocks(zone: Zone, half: number): Rect[] {
  const z1 = zone.z;
  const z0 = zone.z - zone.depth;
  switch (zone.scene) {
    case 'market':
      return [
        { x0: -half, x1: -half + 1.8, z0: z0 + 1, z1: z1 - 1 },
        { x0: half - 1.8, x1: half, z0: z0 + 1, z1: z1 - 1 },
      ];
    case 'kaminarimon':
      return [
        { x0: -half, x1: -3.1, z0: z1 - 7, z1: z1 - 2 },
        { x0: 3.1, x1: half, z0: z1 - 7, z1: z1 - 2 },
      ];
    case 'chinatown':
      return [
        { x0: -half, x1: -half + 1.6, z0: z1 - 6, z1: z1 - 3.5 },
        { x0: half - 1.6, x1: half, z0: z1 - 6, z1: z1 - 3.5 },
      ];
    case 'chedi':
      return CHEDIS.map((c) => ({
        x0: -half + c.x - CHEDI_SIZE / 2,
        x1: -half + c.x + CHEDI_SIZE / 2,
        z0: z1 + c.z - CHEDI_SIZE / 2,
        z1: z1 + c.z + CHEDI_SIZE / 2,
      }));
    case 'alley':
      return [{ x0: -half - 5, x1: -half - 2.4, z0: z1 - 5.8, z1: z1 - 2.2 }];
    case 'shops':
      return [{ x0: -half - 12, x1: -half - 5, z0: z1 - 12, z1: z1 - 4 }];
    default:
      return [];
  }
}

type Draft = Omit<StreetPlace, 'x' | 'z' | 'side' | 'stand' | 'width'>;

/** 스팟 하나를 거리로 펼친다: 할 일 → 랜드마크 → 할 일 → 골목 → 나가는 길 */
export function spotStreet(spot: Spot, city: City): StreetMap {
  const theme = THEMES[spot.scene];
  const half = HALF[theme];
  const mark = LANDMARKS[spot.scene];

  const todo = activitiesOf(spot);
  const activities = todo.map((c): Draft => {
    const cost = choiceCost(c);
    return {
      id: c.id,
      choiceId: c.id,
      kind: c.items.length > 0 ? 'shop' : 'view',
      // 한 가게에서 할 일이 둘이면 같은 간판이 두 번 서지 않게 할 일을 적는다.
      label: c.vendor && todo.filter((o) => o.vendor === c.vendor).length === 1 ? c.vendor : c.title,
      sub: cost > 0 ? money(cost, city.currency) : undefined,
    };
  });

  const exits = exitsOf(spot);
  const ways: Draft[] = [
    ...exits
      .filter((e) => e.choice?.hiddenRoute)
      .map((exit): Draft => ({ id: `exit-${exit.choice!.id}`, kind: 'alley', label: '골목', exit })),
    ...exits
      .filter((e) => !e.choice?.hiddenRoute)
      .map((exit): Draft => {
        const fare = exit.leg.fare + (exit.choice ? choiceCost(exit.choice) : 0);
        return {
          id: `exit-${exit.choice?.id ?? 'main'}`,
          kind: 'exit',
          label: exit.leg.mode === 'walk' ? `${exit.leg.toStop} 방면` : exit.leg.line,
          sub: fare > 0 ? money(fare, city.currency) : undefined,
          exit,
        };
      }),
  ];
  if (!mainLeg(spot)) ways.push({ id: 'finish', kind: 'finish', label: '집으로 가는 공항버스' });

  const places: StreetPlace[] = [];
  let z = -9;
  let side: -1 | 1 = 1;
  const put = (draft: Draft) => {
    const width = draft.kind === 'alley' ? 4.4 : draft.kind === 'finish' || draft.exit?.leg.mode === 'boat' ? 13 : 9;
    z -= width / 2;
    places.push(placed(draft, side, z, width, half));
    z -= width / 2 + 1.5;
    side = side === 1 ? -1 : 1;
  };

  activities.slice(0, 2).forEach(put);
  let zone: Zone | null = null;
  if (mark.at === 'through' || mark.at === 'left') {
    z -= 2;
    zone = { scene: spot.scene, z, ...mark };
    z -= mark.depth + 2;
  }
  activities.slice(2).forEach(put);
  ways.forEach(put);
  const length = -z + 4;
  if (mark.at === 'end' || mark.at === 'hall') zone = { scene: spot.scene, z: -length, ...mark };

  return assemble({ theme, half, length, places, zone, goal: null });
}

/** 도보 구간. 경유지마다 이정표가 서 있고, 길 끝의 문을 지나면 도착한다. */
export function walkStreet(leg: Leg, from: Spot, to: Spot): StreetMap {
  const via = leg.via ?? [];
  const theme: StreetTheme = to.hidden ? 'alley' : THEMES[from.scene] === 'airport' ? 'shops' : THEMES[from.scene];
  const half = theme === 'alley' ? 3.4 : HALF[theme];
  const gap = 22;
  const length = 24 + via.length * gap + 6;
  const places = via.map((label, i) =>
    placed({ id: `via-${i}`, kind: 'waypoint', label }, i % 2 ? -1 : 1, -20 - i * gap, 5, half),
  );
  const mark = LANDMARKS[to.scene];
  // 길 끝에 서 있는 랜드마크는 걸어가는 동안 멀리서부터 보인다.
  const zone: Zone | null = mark.at === 'end' ? { scene: to.scene, z: -length - 30, ...mark } : null;
  return assemble({ theme, half, length, places, zone, goal: to.name });
}

function placed(draft: Draft, side: -1 | 1, z: number, width: number, half: number): StreetPlace {
  const inset = draft.kind === 'alley' ? 0.6 : Math.min(2, half * 0.57);
  return { ...draft, side, z, width, x: side * half, stand: { x: side * (half - inset), z } };
}

/** 골목 입구나 옆길처럼 몇 걸음 들어가 볼 수 있는 장소의 폭. 아니면 0. */
export function sideOpening(place: StreetPlace): number {
  if (place.kind === 'alley') return 3;
  return place.kind === 'exit' && place.exit?.leg.mode === 'walk' ? 5.2 : 0;
}

function assemble(base: Omit<StreetMap, 'start' | 'walk' | 'blocks' | 'lots'>): StreetMap {
  const { half, length, places, zone } = base;
  const walk: Rect[] = [{ x0: -half, x1: half, z0: -length, z1: 4 }];
  if (zone?.at === 'left') walk.push({ x0: -half - zone.open, x1: -half + 2, z0: zone.z - zone.depth, z1: zone.z });
  if (zone?.scene === 'crossing') walk.push({ x0: -half - 11, x1: half + 11, z0: zone.z - zone.depth + 4, z1: zone.z - 4 });
  for (const p of places) {
    const w = sideOpening(p) / 2;
    if (w === 0) continue;
    const [a, b] = [p.side * (half - 2), p.side * (half + 5)];
    walk.push({ x0: Math.min(a, b), x1: Math.max(a, b), z0: p.z - w, z1: p.z + w });
  }

  const lots: Lot[] = [];
  for (const side of [-1, 1] as const) {
    const taken = places.filter((p) => p.side === side).map((p) => [p.z + p.width / 2, p.z - p.width / 2]);
    // 차이나타운의 문은 길 위에 걸쳐 서므로 양옆에도 건물이 이어진다.
    if (zone && ((zone.at === 'through' && zone.scene !== 'chinatown') || (zone.at === 'left' && side === -1))) taken.push([zone.z, zone.z - zone.depth]);
    taken.sort((a, b) => b[0] - a[0]);
    let cursor = 12;
    for (const [near, far] of taken) {
      if (cursor - near > 1.2) lots.push({ side, z1: cursor, z0: near });
      cursor = Math.min(cursor, far);
    }
    if (cursor > -length - 4) lots.push({ side, z1: cursor, z0: -length - 4 });
  }

  const blocks = zone && (zone.at === 'through' || zone.at === 'left') ? zoneBlocks(zone, half) : [];
  return { ...base, start: { x: 0, z: 1 }, walk, blocks, lots };
}

/* ---------- 걷기 ---------- */

export function canStand(map: StreetMap, x: number, z: number, body = BODY): boolean {
  const room = body - BODY + PROP_BODY;
  return isOpen(map, x, z, body) && !map.props?.some((b) => x > b.x0 - room && x < b.x1 + room && z > b.z0 - room && z < b.z1 + room);
}

/** 길에 놓인 물건은 빼고 벽과 건물만 본다. */
export function isOpen(map: StreetMap, x: number, z: number, body: number): boolean {
  return (
    map.walk.some((r) => x >= r.x0 + body && x <= r.x1 - body && z >= r.z0 + body && z <= r.z1 - body) &&
    !map.blocks.some((b) => x > b.x0 - body && x < b.x1 + body && z > b.z0 - body && z < b.z1 + body)
  );
}

/** 그 자리가 막혀 있으면 둘레를 넓혀 가며 설 수 있는 곳을 찾는다. */
export function nearestOpen(map: StreetMap, p: Point): Point {
  for (let d = 0; d < 6; d += 0.2) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const q = { x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d };
      if (canStand(map, q.x, q.z)) return q;
    }
  }
  return { ...map.start };
}

/** 막힌 방향은 버리고 벽을 따라 미끄러진다. */
export function move(map: StreetMap, p: Point, dx: number, dz: number): Point {
  if (canStand(map, p.x + dx, p.z + dz)) return { x: p.x + dx, z: p.z + dz };
  if (canStand(map, p.x + dx, p.z)) return { x: p.x + dx, z: p.z };
  if (canStand(map, p.x, p.z + dz)) return { x: p.x, z: p.z + dz };
  return p;
}

const CELL = 0.5;
/** 길찾기는 벽에서 조금 더 떨어져 걷는다. */
const CLEARANCE = BODY + 0.08;

function clearLine(map: StreetMap, a: Point, b: Point): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
  for (let i = 0; i <= n; i++) {
    const t = n === 0 ? 0 : i / n;
    if (!canStand(map, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
  }
  return true;
}

/** 막힌 곳을 돌아가는 길(격자 A*). 갈 수 없는 곳을 가리키면 가장 가까운 설 수 있는 자리로 간다. */
export function routeTo(map: StreetMap, from: Point, to: Point): Point[] {
  if (clearLine(map, from, to)) return [to];

  const key = (i: number, j: number) => `${i},${j}`;
  const at = (i: number, j: number): Point => ({ x: i * CELL, z: j * CELL });
  const [gi, gj] = [Math.round(to.x / CELL), Math.round(to.z / CELL)];
  const start = { i: Math.round(from.x / CELL), j: Math.round(from.z / CELL) };
  const cost = new Map<string, number>([[key(start.i, start.j), 0]]);
  const parent = new Map<string, { i: number; j: number }>();
  const open: { i: number; j: number; f: number }[] = [{ ...start, f: 0 }];
  const closed = new Set<string>();
  let best = { ...start, h: Infinity };

  while (open.length > 0) {
    let pick = 0;
    for (let k = 1; k < open.length; k++) if (open[k].f < open[pick].f) pick = k;
    const { i, j } = open.splice(pick, 1)[0];
    const id = key(i, j);
    if (closed.has(id)) continue;
    closed.add(id);
    const h = Math.hypot(i - gi, j - gj);
    if (h < best.h) best = { i, j, h };
    if (h < 1) break;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        if (di === 0 && dj === 0) continue;
        const [ni, nj] = [i + di, j + dj];
        const next = key(ni, nj);
        const p = at(ni, nj);
        if (closed.has(next) || !canStand(map, p.x, p.z, CLEARANCE)) continue;
        const g = cost.get(id)! + Math.hypot(di, dj);
        if (g >= (cost.get(next) ?? Infinity)) continue;
        cost.set(next, g);
        parent.set(next, { i, j });
        open.push({ i: ni, j: nj, f: g + Math.hypot(ni - gi, nj - gj) });
      }
    }
  }

  const cells: Point[] = [];
  for (let c: { i: number; j: number } | undefined = best; c; c = parent.get(key(c.i, c.j))) cells.unshift(at(c.i, c.j));
  if (canStand(map, to.x, to.z) && clearLine(map, cells[cells.length - 1], to)) cells.push(to);

  // 곧게 갈 수 있는 구간은 하나로 잇는다.
  const path: Point[] = [];
  let here = from;
  for (let k = 0; k < cells.length; ) {
    let far = k;
    for (let m = cells.length - 1; m > k; m--) {
      if (clearLine(map, here, cells[m])) {
        far = m;
        break;
      }
    }
    path.push(cells[far]);
    here = cells[far];
    k = far + 1;
  }
  return path;
}

export function nearestPlace(map: StreetMap, p: Point): StreetPlace | null {
  let best: StreetPlace | null = null;
  let bestD = REACH;
  for (const place of map.places) {
    const d = Math.hypot(place.stand.x - p.x, place.stand.z - p.z);
    if (d < bestD) {
      best = place;
      bestD = d;
    }
  }
  return best;
}
