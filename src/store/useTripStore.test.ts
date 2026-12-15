import { beforeEach, describe, expect, it, vi } from 'vitest';

// node 환경에는 localStorage가 없으므로 메모리 구현을 먼저 깔아 둔다.
vi.hoisted(() => {
  const memory = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => void memory.set(k, v),
    removeItem: (k: string) => void memory.delete(k),
  });
});

import { CITIES, ORIGINS, activitiesOf, choiceCost, exitsOf, getSpot, mainLeg, type City } from '../data/destinations';
import { canStand, move, nearestPlace, routeTo, spotStreet, walkStreet, type Point, type StreetMap } from '../utils/street';
import { getLocalTime, getSkyPhase } from '../utils/timeAndSound';
import { flightElapsed, tripSpent, useTripStore } from './useTripStore';

const store = () => useTripStore.getState();

/** 시작 스팟부터 마지막 스팟까지, 나가는 길을 고르는 모든 순서. null은 기본 노선이다. */
function allRoutes(city: City): (string | null)[][] {
  const walk = (spotId: string, seen: string[]): (string | null)[][] => {
    if (seen.includes(spotId)) throw new Error(`순환 경로: ${[...seen, spotId].join(' → ')}`);
    const spot = getSpot(city, spotId);
    const onward = exitsOf(spot).flatMap(({ choice, leg }) =>
      walk(leg.to, [...seen, spotId]).map((rest) => [choice?.id ?? null, ...rest]),
    );
    return mainLeg(spot) ? onward : [[], ...onward];
  };
  return walk(city.startSpotId, []);
}

/** 자동 걷기와 같은 방식으로 실제 충돌 판정을 거치며 걷는다. */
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

/** 걸을 수 있는 곳의 구석구석 */
function corners(map: StreetMap): Point[] {
  return map.walk.flatMap((r) =>
    [r.x0 + 0.5, r.x1 - 0.5].flatMap((x) => [r.z0 + 0.5, (r.z0 + r.z1) / 2, r.z1 - 0.5].map((z) => ({ x, z }))),
  ).filter((p) => canStand(map, p.x, p.z));
}

function startTrip(city: City, budgetId: string) {
  store().reset();
  store().issueTicket(city.id, 'ICN');
  store().chooseSeat('14A');
  store().board();
  store().skipFlight();
  store().exchange(budgetId);
  store().enterCity();
}

beforeEach(() => {
  vi.useRealTimers();
  useTripStore.setState({ trip: null, history: [] });
});

describe.each(CITIES)('$name 데이터', (city) => {
  it('스팟과 스탬프 id가 겹치지 않고 모든 스팟에 도달할 수 있다', () => {
    const ids = city.spots.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);

    const stamps = city.spots.flatMap((s) => [
      s.stamp.id,
      ...s.choices.flatMap((c) => (c.bonusStamp ? [c.bonusStamp.id] : [])),
    ]);
    expect(new Set(stamps).size).toBe(stamps.length);

    const reached = new Set([city.startSpotId]);
    const queue = [city.startSpotId];
    while (queue.length) {
      const spot = getSpot(city, queue.pop()!);
      for (const { leg } of exitsOf(spot)) {
        if (!reached.has(leg.to)) {
          reached.add(leg.to);
          queue.push(leg.to);
        }
      }
    }
    expect([...reached].sort()).toEqual([...ids].sort());
  });

  it('선택지가 2~3개이고, 공항을 뺀 모든 스팟에 무료 선택지가 있다', () => {
    for (const spot of city.spots) {
      expect(spot.choices.length, spot.id).toBeGreaterThanOrEqual(2);
      expect(spot.choices.length, spot.id).toBeLessThanOrEqual(3);
      if (spot.id !== city.startSpotId) {
        expect(Math.min(...spot.choices.map(choiceCost)), spot.id).toBe(0);
      }
      for (const c of spot.choices) if (c.items.length) expect(c.vendor, `${spot.id}/${c.id}`).toBeTruthy();
    }
  });

  it('항공편은 존재하는 출발지만 가리킨다', () => {
    for (const code of Object.keys(city.flights)) expect(ORIGINS.some((o) => o.code === code)).toBe(true);
  });

  it('어느 길로 가든, 가장 적은 예산으로 모든 일을 다 하고도 완주하고 잔액이 맞는다', () => {
    for (const route of allRoutes(city)) {
      startTrip(city, 'light');
      for (const exitId of [...route, undefined]) {
        const entry = store().trip!.log.at(-1)!;
        const activities = activitiesOf(getSpot(city, entry.spotId));
        for (const choice of activities) {
          while (store().trip!.wallet < choiceCost(choice)) store().topUp();
          store().choose(choice.id);
        }
        expect(store().trip!.log.at(-1)!.choiceIds).toEqual(activities.map((c) => c.id));
        if (exitId === undefined) break;
        store().depart(exitId);
        expect(store().trip!.transit).not.toBeNull();
        store().arrive();
      }
      store().finish();
      const trip = store().trip!;
      expect(trip.phase).toBe('SUMMARY');
      expect(trip.log).toHaveLength(route.length + 1);
      expect(trip.wallet).toBe(trip.exchanged - tripSpent(trip));
      expect(trip.wallet).toBeGreaterThanOrEqual(0);
    }
  });

  it('모든 선택지와 나가는 길이 거리에 있고, 어디서든 걸어서 갈 수 있다', () => {
    for (const spot of city.spots) {
      const map = spotStreet(spot, city);
      const onStreet = map.places.flatMap((p) => p.choiceId ?? p.exit?.choice?.id ?? []);
      expect(onStreet.sort(), spot.id).toEqual(spot.choices.map((c) => c.id).sort());
      expect(map.places.some((p) => p.kind === 'finish'), spot.id).toBe(!mainLeg(spot));

      const origins = [map.start, ...map.places.map((p) => p.stand), ...corners(map)];
      for (const from of origins) {
        for (const place of map.places) {
          const end = walkAlong(map, from, place.stand);
          expect(nearestPlace(map, end)?.id, `${spot.id}: ${JSON.stringify(from)} → ${place.id}`).toBe(place.id);
        }
      }
    }
  });

  it('도보 구간은 경유지를 순서대로 지나 끝까지 걸을 수 있다', () => {
    for (const spot of city.spots) {
      for (const { leg } of exitsOf(spot)) {
        if (leg.mode !== 'walk') continue;
        const map = walkStreet(leg, spot, getSpot(city, leg.to));
        expect(map.places.map((p) => p.label)).toEqual(leg.via ?? []);
        const passed: string[] = [];
        let p = map.start;
        while (p.z > -map.length + 2) {
          const next = move(map, p, 0, -0.1);
          expect(next.z).toBeLessThan(p.z);
          p = next;
          const near = nearestPlace(map, p);
          if (near && passed.at(-1) !== near.label) passed.push(near.label);
        }
        expect(passed).toEqual(leg.via ?? []);
      }
    }
  });
});

describe('상태 머신', () => {
  const osaka = CITIES[0];

  it('순서를 건너뛰는 호출은 무시한다', () => {
    store().board();
    expect(store().trip).toBeNull();
    store().issueTicket('osaka', 'ICN');
    store().board(); // 좌석을 고르기 전
    expect(store().trip!.phase).toBe('DEPARTURE');
    store().choose('rapit');
    store().finish();
    expect(store().trip!.phase).toBe('DEPARTURE');
  });

  it('직항이 없는 노선은 발권하지 않는다', () => {
    store().issueTicket('bangkok', 'CJU');
    expect(store().trip).toBeNull();
  });

  it('같은 일을 두 번 눌러도, 출발을 두 번 눌러도 한 번만 결제한다', () => {
    startTrip(osaka, 'normal');
    store().choose('rapit'); // 타고 떠나는 길은 거리에서 하는 일이 아니다
    expect(store().trip!.wallet).toBe(20000);
    store().depart('rapit');
    store().depart('rapit');
    expect(store().trip!.wallet).toBe(20000 - 1490);
    expect(store().trip!.docs.filter((d) => d.kind === 'ticket')).toHaveLength(1);
    store().arrive();
    const paid = activitiesOf(getSpot(osaka, store().trip!.log.at(-1)!.spotId)).find((c) => choiceCost(c) > 0)!;
    const before = store().trip!.wallet;
    store().choose(paid.id);
    store().choose(paid.id);
    expect(store().trip!.wallet).toBe(before - choiceCost(paid));
  });

  it('잔액이 모자란 일은 막고, 없는 길로는 떠나지 않는다', () => {
    startTrip(osaka, 'normal');
    store().depart(null); // 공항에는 기본 노선이 없다
    expect(store().trip!.transit).toBeNull();
    store().depart('rapit');
    store().arrive();
    const paid = activitiesOf(getSpot(osaka, store().trip!.log.at(-1)!.spotId)).find((c) => choiceCost(c) > 0)!;
    useTripStore.setState({ trip: { ...store().trip!, wallet: 1 } });
    store().choose(paid.id);
    expect(store().trip!.log.at(-1)!.choiceIds).toEqual([]);
  });

  it('선택을 하나만 저장하던 이전 기록을 새 형태로 읽는다', () => {
    startTrip(osaka, 'normal');
    const { pos: _pos, ...rest } = store().trip!;
    const legacy = { ...rest, log: rest.log.map(({ choiceIds: _ids, ...l }) => ({ ...l, choiceId: 'rapit' })) };
    const saved = useTripStore.persist.getOptions().migrate!({ trip: null, history: [legacy] }, 1) as unknown as { history: { pos: null; log: { choiceIds: string[] }[] }[] };
    expect(saved.history[0].pos).toBeNull();
    expect(saved.history[0].log[0].choiceIds).toEqual(['rapit']);
  });

  it('비행 속도를 바꿔도 지나온 시간은 유지되고, 끝나기 전에는 착륙하지 않는다', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000_000_000);
    store().issueTicket('osaka', 'ICN');
    store().setSpeed('x60');
    store().chooseSeat('14A');
    store().board();
    vi.advanceTimersByTime(20_000);
    expect(flightElapsed(store().trip!.flight, Date.now())).toBeCloseTo(20);
    store().setSpeed('demo10');
    expect(flightElapsed(store().trip!.flight, Date.now())).toBeCloseTo(20);
    store().land();
    expect(store().trip!.phase).toBe('IN_FLIGHT');
    vi.advanceTimersByTime(10_000);
    store().land();
    expect(store().trip!.phase).toBe('ARRIVED');
  });
});

describe('현지 시간', () => {
  it('UTC 오프셋으로 계산하고 날짜 경계를 넘는다', () => {
    const now = Date.UTC(2026, 11, 15, 16, 30);
    expect(getLocalTime(now, 9)).toMatchObject({ day: 16, hour: 1, minute: 30 });
    expect(getLocalTime(now, 7)).toMatchObject({ day: 15, hour: 23, minute: 30 });
  });

  it('시각을 하늘 단계로 바꾼다', () => {
    expect([4, 5, 7, 16, 17, 19].map(getSkyPhase)).toEqual(['night', 'dawn', 'day', 'day', 'dusk', 'night']);
  });
});
