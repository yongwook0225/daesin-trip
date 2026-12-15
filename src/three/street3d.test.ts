import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

// node에는 캔버스가 없으므로 간판 글자를 그리는 부분만 흉내 낸다.
vi.hoisted(() => {
  const pen = new Proxy({} as Record<string, unknown>, {
    get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createRadialGradient' ? () => ({ addColorStop: () => undefined }) : () => undefined),
    set: () => true,
  });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen, style: {} }) });
});

import { CITIES, exitsOf, getSpot, type City } from '../data/destinations';
import { canStand, move, nearestPlace, routeTo, spotStreet, walkStreet, type Point, type StreetMap } from '../utils/street';
import { PALETTE3D } from './kit';
import { Crowd, Person, TRAVELER } from './people';
import { buildStreet, type StreetModel } from './streetWorld';

interface Built {
  name: string;
  map: StreetMap;
  model: StreetModel;
}

/** 여행에서 만나는 모든 거리를 실제 게임과 같은 씨앗값으로 세운다. */
function allStreets(city: City): Built[] {
  const build = (name: string, map: StreetMap, seed: number): Built => ({ name, map, model: buildStreet(map, city, PALETTE3D.day, seed) });
  return city.spots.flatMap((spot, i) => [
    build(spot.id, spotStreet(spot, city), i + 1),
    ...exitsOf(spot)
      .filter((e) => e.leg.mode === 'walk')
      .map(({ leg }) => {
        const to = getSpot(city, leg.to);
        return build(`${spot.id}→${leg.to}`, walkStreet(leg, spot, to), city.spots.indexOf(to) + 11);
      }),
  ]);
}

function walkAlong(map: StreetMap, from: Point, to: Point): Point {
  let p = from;
  for (const goal of routeTo(map, from, to)) {
    for (let i = 0; i < 4000; i++) {
      const d = Math.hypot(goal.x - p.x, goal.z - p.z);
      if (d < 0.12) break;
      const next = move(map, p, ((goal.x - p.x) / d) * 0.1, ((goal.z - p.z) / d) * 0.1);
      if (next.x === p.x && next.z === p.z) break;
      p = next;
    }
  }
  return p;
}

describe.each(CITIES)('$name 3D 거리', (city) => {
  const streets = allStreets(city);

  it('길에 놓인 물건을 피해서 모든 장소와 길 끝까지 걸어갈 수 있다', () => {
    for (const { name, map } of streets) {
      expect(map.props!.length, name).toBeGreaterThan(0);
      expect(canStand(map, map.start.x, map.start.z), `${name} 시작점`).toBe(true);
      const places = map.places.filter((p) => p.kind !== 'waypoint');
      for (const place of places) expect(canStand(map, place.stand.x, place.stand.z), `${name} ${place.id} 앞이 막힘`).toBe(true);
      for (const from of [map.start, ...places.map((p) => p.stand)]) {
        for (const place of places) expect(nearestPlace(map, walkAlong(map, from, place.stand))?.id, `${name}: ${JSON.stringify(from)} → ${place.id}`).toBe(place.id);
      }
      const end = walkAlong(map, map.start, { x: 0, z: -map.length + 1 });
      expect(end.z, `${name} 길 끝`).toBeLessThan(-map.length + 2);
    }
  });

  it('행인이 물건이나 서로를 뚫고 지나가지 않고, 멈춰 서지도 않는다', { timeout: 60_000 }, () => {
    const player = new THREE.Vector3(0, 0, 1);
    for (const { name, map } of streets) {
      const crowd = new Crowd(map, Math.min(18, Math.round(map.length / (map.theme === 'alley' ? 9 : 5.5))), 5, false);
      expect(crowd.walkers.length, name).toBeGreaterThan(1);
      const walked = crowd.walkers.map(() => 0);
      let overlaps = 0;
      for (let frame = 0; frame < 2700; frame++) {
        const before = crowd.walkers.map((w) => [w.x, w.z]);
        crowd.update(1 / 30, player);
        crowd.walkers.forEach((w, i) => {
          if (!canStand(map, w.x, w.z)) throw new Error(`${name}: 행인이 물건 속에 있음 ${w.x.toFixed(1)}, ${w.z.toFixed(1)}`);
          walked[i] += Math.hypot(w.x - before[i][0], w.z - before[i][1]);
          for (const o of crowd.walkers.slice(i + 1)) if (Math.hypot(o.x - w.x, o.z - w.z) < 0.35) overlaps++;
        });
      }
      expect(Math.min(...walked), `${name}: 멈춰 선 행인`).toBeGreaterThan(45);
      expect(overlaps / (2700 * crowd.walkers.length), `${name}: 서로 겹친 시간`).toBeLessThan(0.01);
    }
  });
});

it('유람선 승객은 의자에 앉아 다리 밑으로 지나간다', () => {
  const osaka = CITIES[0];
  const spot = osaka.spots.find((s) => s.scene === 'canal')!;
  const { group, animate } = buildStreet(spotStreet(spot, osaka), osaka, PALETTE3D.day, 3);
  let under = 0;
  for (let t = 0; t < 95; t += 0.5) {
    animate.forEach((fn) => fn(t));
    group.updateMatrixWorld(true);
    group.traverse((o) => {
      if (!o.children.some((c) => c.userData.person)) return;
      const box = new THREE.Box3().setFromObject(o);
      if (box.max.x < -6 || box.min.x > 6) return;
      under++;
      expect(box.max.y).toBeLessThan(-0.6);
    });
  }
  expect(under).toBeGreaterThan(5);
});

it('앉은 사람의 엉덩이는 앉는 면에 닿고 발은 바닥에 닿는다', () => {
  const person = new Person(TRAVELER);
  person.sit(0, 1.3, 0, 0);
  person.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(person.root);
  expect(box.min.y).toBeGreaterThan(0.88);
  expect(box.min.y).toBeLessThan(1.0);
  expect(box.max.y - 1.3).toBeGreaterThan(0.95);
  expect(box.max.y - 1.3).toBeLessThan(1.2);
});
