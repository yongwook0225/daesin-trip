import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  choiceCost,
  getCity,
  getOrigin,
  getSpot,
  exitsOf,
  mainLeg,
  type City,
  type LineItem,
  type Leg,
  type Stamp,
} from '../data/destinations';
import type { SkyPhase } from '../utils/timeAndSound';

/* ------------------------------------------------------------------ */
/* 상태 머신: IDLE → DEPARTURE → IN_FLIGHT → ARRIVED → EXPLORING → SUMMARY */
/* ------------------------------------------------------------------ */

export type TripPhase = 'IDLE' | 'DEPARTURE' | 'IN_FLIGHT' | 'ARRIVED' | 'EXPLORING' | 'SUMMARY';

export type FlightSpeed = 'x30' | 'x60' | 'demo30' | 'demo10';

export const FLIGHT_SPEEDS: { id: FlightSpeed; label: string; hint: string }[] = [
  { id: 'x30', label: '느긋하게', hint: '1초에 30초' },
  { id: 'x60', label: '보통', hint: '1초에 1분' },
  { id: 'demo30', label: '빠르게', hint: '30초 비행' },
  { id: 'demo10', label: '순식간에', hint: '10초 비행' },
];

/** 실제 1초 동안 흐르는 비행 시간(분) */
export function flightRate(speed: FlightSpeed, totalMinutes: number): number {
  switch (speed) {
    case 'x30':
      return 0.5;
    case 'x60':
      return 1;
    case 'demo30':
      return totalMinutes / 30;
    case 'demo10':
      return totalMinutes / 10;
  }
}

/**
 * 진행 상황은 카운터가 아니라 기준 시각(anchorAt)으로 저장한다.
 * 새로고침하거나 탭이 잠들어도 비행기는 계속 난다.
 */
export interface Flight {
  flightNo: string;
  gate: string;
  minutes: number;
  speed: FlightSpeed;
  elapsedAtAnchor: number;
  anchorAt: number;
  serviceId: string | null;
}

export function flightElapsed(flight: Flight, now: number): number {
  if (flight.anchorAt === 0) return 0;
  const seconds = Math.max(0, now - flight.anchorAt) / 1000;
  return Math.min(flight.minutes, flight.elapsedAtAnchor + seconds * flightRate(flight.speed, flight.minutes));
}

export interface Transit {
  fromId: string;
  leg: Leg;
  startedAt: number;
  durationMs: number;
}

/** 탈것은 지나가는 역이 많을수록 오래 탄다. 도보 구간은 직접 걸으므로 쓰지 않는다. */
export function transitDuration(leg: Leg): number {
  return Math.min(15_000, 5000 + (leg.via?.length ?? 0) * 1500);
}

export interface TripDoc {
  id: string;
  kind: 'boarding' | 'exchange' | 'ticket' | 'receipt';
  at: number;
  title: string;
  /** 탑승권·승차권의 출발/도착 */
  from?: string;
  to?: string;
  sub?: string;
  items: LineItem[];
  total: number;
}

export interface StampRecord extends Stamp {
  at: number;
  spotId: string;
  bonus: boolean;
}

export interface LogEntry {
  spotId: string;
  arrivedAt: number;
  arrivedBy: Leg | null;
  /** 이곳에서 한 일과 떠날 때 고른 길, 순서대로 */
  choiceIds: string[];
  cost: number;
}

export interface Trip {
  id: string;
  cityId: string;
  originCode: string;
  phase: Exclude<TripPhase, 'IDLE'>;
  startedAt: number;
  endedAt: number | null;
  seat: string | null;
  flight: Flight;
  exchanged: number;
  wallet: number;
  docs: TripDoc[];
  stamps: StampRecord[];
  log: LogEntry[];
  transit: Transit | null;
  /** 지금 걷고 있는 거리에서의 위치. null이면 거리의 시작점이다. */
  pos: { x: number; z: number } | null;
}

export interface Settings {
  sound: boolean;
  volume: number;
  /** auto면 현지 시각을 따른다 */
  sky: 'auto' | SkyPhase;
  speed: FlightSpeed;
}

export function tripSpent(trip: Trip): number {
  return trip.docs
    .filter((d) => d.kind === 'ticket' || d.kind === 'receipt')
    .reduce((sum, d) => sum + d.total, 0);
}

interface TripState {
  trip: Trip | null;
  history: Trip[];
  settings: Settings;

  issueTicket: (cityId: string, originCode: string) => void;
  chooseSeat: (seat: string) => void;
  setSpeed: (speed: FlightSpeed) => void;
  board: () => void;
  orderCabinService: (serviceId: string) => void;
  skipFlight: () => void;
  /** 비행이 실제로 끝났을 때만 도착 처리한다 */
  land: () => void;
  exchange: (budgetId: string) => void;
  enterCity: () => void;
  choose: (choiceId: string) => void;
  topUp: () => void;
  /** 고른 길로 떠난다. null이면 스팟의 기본 노선을 탄다. */
  depart: (exitChoiceId: string | null) => void;
  savePosition: (pos: { x: number; z: number }) => void;
  arrive: () => void;
  finish: () => void;
  reset: () => void;
  removeHistory: (tripId: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
}

let sequence = 0;
const newId = () => `${Date.now().toString(36)}-${(sequence++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function withStamp(trip: Trip, stamp: Stamp, spotId: string, bonus: boolean): StampRecord[] {
  if (trip.stamps.some((s) => s.id === stamp.id)) return trip.stamps;
  return [...trip.stamps, { ...stamp, at: Date.now(), spotId, bonus }];
}

function topUpDoc(city: City): TripDoc {
  return {
    id: newId(),
    kind: 'exchange',
    at: Date.now(),
    title: '비상금 봉투',
    sub: '양말 속에 넣어 둔 돈',
    items: [{ name: '비상금', price: city.topUp }],
    total: city.topUp,
  };
}

function arriveAtSpot(trip: Trip, city: City, spotId: string, by: Leg | null): Trip {
  const spot = getSpot(city, spotId);
  return {
    ...trip,
    transit: null,
    pos: null,
    stamps: withStamp(trip, spot.stamp, spotId, false),
    log: [...trip.log, { spotId, arrivedAt: Date.now(), arrivedBy: by, choiceIds: [], cost: 0 }],
  };
}

export const useTripStore = create<TripState>()(
  persist(
    (set, get) => {
      /** 지정한 단계일 때만 여행을 갱신한다. 중복 클릭이나 늦은 타이머는 무시된다. */
      const update = (phase: Trip['phase'], fn: (trip: Trip, city: City) => Trip | null) => {
        const trip = get().trip;
        if (!trip || trip.phase !== phase) return;
        const next = fn(trip, getCity(trip.cityId));
        if (next) set({ trip: next });
      };

      return {
        trip: null,
        history: [],
        settings: { sound: false, volume: 0.6, sky: 'auto', speed: 'demo30' },

        issueTicket: (cityId, originCode) => {
          if (get().trip) return;
          const route = getCity(cityId).flights[originCode];
          if (!route) return;
          getOrigin(originCode);
          set({
            trip: {
              id: newId(),
              cityId,
              originCode,
              phase: 'DEPARTURE',
              startedAt: Date.now(),
              endedAt: null,
              seat: null,
              flight: {
                ...route,
                speed: get().settings.speed,
                elapsedAtAnchor: 0,
                anchorAt: 0,
                serviceId: null,
              },
              exchanged: 0,
              wallet: 0,
              docs: [],
              stamps: [],
              log: [],
              transit: null,
              pos: null,
            },
          });
        },

        chooseSeat: (seat) => update('DEPARTURE', (trip) => ({ ...trip, seat })),

        setSpeed: (speed) => {
          set((s) => ({ settings: { ...s.settings, speed } }));
          const trip = get().trip;
          if (!trip || (trip.phase !== 'DEPARTURE' && trip.phase !== 'IN_FLIGHT')) return;
          const now = Date.now();
          const flying = trip.phase === 'IN_FLIGHT';
          set({
            trip: {
              ...trip,
              flight: {
                ...trip.flight,
                speed,
                elapsedAtAnchor: flying ? flightElapsed(trip.flight, now) : 0,
                anchorAt: flying ? now : 0,
              },
            },
          });
        },

        board: () =>
          update('DEPARTURE', (trip, city) => {
            if (!trip.seat) return null;
            const origin = getOrigin(trip.originCode);
            return {
              ...trip,
              phase: 'IN_FLIGHT',
              flight: { ...trip.flight, anchorAt: Date.now(), elapsedAtAnchor: 0 },
              docs: [
                ...trip.docs,
                {
                  id: newId(),
                  kind: 'boarding',
                  at: Date.now(),
                  title: trip.flight.flightNo,
                  from: origin.code,
                  to: city.airport.code,
                  sub: `좌석 ${trip.seat} · 게이트 ${trip.flight.gate}`,
                  items: [],
                  total: 0,
                },
              ],
            };
          }),

        orderCabinService: (serviceId) =>
          update('IN_FLIGHT', (trip) =>
            trip.flight.serviceId ? null : { ...trip, flight: { ...trip.flight, serviceId } },
          ),

        skipFlight: () =>
          update('IN_FLIGHT', (trip) => ({
            ...trip,
            phase: 'ARRIVED',
            flight: { ...trip.flight, elapsedAtAnchor: trip.flight.minutes, anchorAt: Date.now() },
          })),

        land: () =>
          update('IN_FLIGHT', (trip) =>
            flightElapsed(trip.flight, Date.now()) >= trip.flight.minutes ? { ...trip, phase: 'ARRIVED' } : null,
          ),

        exchange: (budgetId) =>
          update('ARRIVED', (trip, city) => {
            const budget = city.budgets.find((b) => b.id === budgetId);
            if (!budget || trip.exchanged > 0) return null;
            return {
              ...trip,
              exchanged: budget.amount,
              wallet: budget.amount,
              docs: [
                ...trip.docs,
                {
                  id: newId(),
                  kind: 'exchange',
                  at: Date.now(),
                  title: `${city.airport.code} 공항 환전소`,
                  sub: `고정 환율 1${city.currency.code} = ${city.currency.krwPerUnit}원`,
                  items: [{ name: `${city.currency.code} 지급`, price: budget.amount }],
                  total: budget.amount,
                },
              ],
            };
          }),

        enterCity: () =>
          update('ARRIVED', (trip, city) =>
            trip.exchanged > 0 ? { ...arriveAtSpot(trip, city, city.startSpotId, null), phase: 'EXPLORING' } : null,
          ),

        choose: (choiceId) =>
          update('EXPLORING', (trip, city) => {
            const entry = trip.log.at(-1);
            if (!entry || entry.choiceIds.includes(choiceId) || trip.transit) return null;
            const spot = getSpot(city, entry.spotId);
            const choice = spot.choices.find((c) => c.id === choiceId);
            if (!choice || choice.next) return null;
            const cost = choiceCost(choice);
            if (cost > trip.wallet) return null;
            return {
              ...trip,
              wallet: trip.wallet - cost,
              log: [...trip.log.slice(0, -1), { ...entry, choiceIds: [...entry.choiceIds, choiceId], cost: entry.cost + cost }],
              stamps: choice.bonusStamp ? withStamp(trip, choice.bonusStamp, spot.id, true) : trip.stamps,
              docs:
                choice.items.length > 0
                  ? [
                      ...trip.docs,
                      {
                        id: newId(),
                        kind: 'receipt',
                        at: Date.now(),
                        title: choice.vendor ?? spot.name,
                        sub: spot.name,
                        items: choice.items,
                        total: cost,
                      },
                    ]
                  : trip.docs,
            };
          }),

        topUp: () =>
          update('EXPLORING', (trip, city) => ({
            ...trip,
            wallet: trip.wallet + city.topUp,
            exchanged: trip.exchanged + city.topUp,
            docs: [...trip.docs, topUpDoc(city)],
          })),

        depart: (exitChoiceId) =>
          update('EXPLORING', (trip, city) => {
            const entry = trip.log.at(-1);
            if (!entry || trip.transit) return null;
            const spot = getSpot(city, entry.spotId);
            const exit = exitsOf(spot).find((e) => (e.choice?.id ?? null) === exitChoiceId);
            if (!exit) return null;
            const { choice, leg } = exit;
            const ticketCost = choice ? choiceCost(choice) : 0;

            let next = trip;
            // 차비가 모자라 길에 갇히지 않도록 비상금을 자동으로 꺼낸다.
            while (next.wallet < ticketCost + leg.fare) {
              next = {
                ...next,
                wallet: next.wallet + city.topUp,
                exchanged: next.exchanged + city.topUp,
                docs: [...next.docs, topUpDoc(city)],
              };
            }

            const docs = [...next.docs];
            if (choice && choice.items.length > 0) {
              docs.push({
                id: newId(),
                kind: 'receipt',
                at: Date.now(),
                title: choice.vendor ?? spot.name,
                sub: spot.name,
                items: choice.items,
                total: ticketCost,
              });
            }
            if (leg.mode !== 'walk') {
              docs.push({
                id: newId(),
                kind: 'ticket',
                at: Date.now(),
                title: leg.line,
                from: leg.from,
                to: leg.toStop,
                sub: leg.fare === 0 ? '선결제 승차권' : undefined,
                items: [],
                total: leg.fare,
              });
            }
            return {
              ...next,
              wallet: next.wallet - ticketCost - leg.fare,
              docs,
              pos: null,
              stamps: choice?.bonusStamp ? withStamp(trip, choice.bonusStamp, spot.id, true) : trip.stamps,
              log: choice
                ? [
                    ...trip.log.slice(0, -1),
                    { ...entry, choiceIds: [...entry.choiceIds, choice.id], cost: entry.cost + ticketCost },
                  ]
                : trip.log,
              transit: { fromId: spot.id, leg, startedAt: Date.now(), durationMs: transitDuration(leg) },
            };
          }),

        savePosition: (pos) => update('EXPLORING', (trip) => ({ ...trip, pos })),

        arrive: () =>
          update('EXPLORING', (trip, city) =>
            trip.transit ? arriveAtSpot(trip, city, trip.transit.leg.to, trip.transit.leg) : null,
          ),

        finish: () => {
          const trip = get().trip;
          if (!trip || trip.phase !== 'EXPLORING' || trip.transit) return;
          const entry = trip.log.at(-1);
          if (!entry || mainLeg(getSpot(getCity(trip.cityId), entry.spotId))) return;
          const done: Trip = { ...trip, phase: 'SUMMARY', endedAt: Date.now() };
          set((s) => ({ trip: done, history: [done, ...s.history].slice(0, 50) }));
        },

        reset: () => set({ trip: null }),

        removeHistory: (tripId) => set((s) => ({ history: s.history.filter((t) => t.id !== tripId) })),

        updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      };
    },
    {
      name: 'daesin-trip',
      version: 3,
      // v1은 장소마다 선택을 하나만 저장했고, v2의 위치는 2D 거리의 좌표였다.
      migrate: (saved) => {
        const data = saved as { trip?: LegacyTrip | null; history?: LegacyTrip[] };
        return { ...data, trip: data.trip && upgradeTrip(data.trip), history: data.history?.map(upgradeTrip) };
      },
      storage: createJSONStorage(() => localStorage),
      partialize: ({ trip, history, settings }) => ({ trip, history, settings }),
      // 저장된 뒤에 도시 데이터가 바뀌어 더는 읽을 수 없는 여행은 버린다.
      merge: (saved, current) => {
        const data = (saved ?? {}) as Partial<Pick<TripState, 'trip' | 'history' | 'settings'>>;
        return {
          ...current,
          trip: data.trip && isReadable(data.trip) ? data.trip : null,
          history: (data.history ?? []).filter(isReadable),
          settings: { ...current.settings, ...data.settings },
        };
      },
    },
  ),
);

type LegacyTrip = Omit<Trip, 'log' | 'pos'> & { log: (Omit<LogEntry, 'choiceIds'> & { choiceId?: string | null; choiceIds?: string[] })[] };

function upgradeTrip(trip: LegacyTrip): Trip {
  return {
    ...trip,
    pos: null,
    log: trip.log.map(({ choiceId, choiceIds, ...entry }) => ({ ...entry, choiceIds: choiceIds ?? (choiceId ? [choiceId] : []) })),
  };
}

function isReadable(trip: Trip): boolean {
  try {
    const city = getCity(trip.cityId);
    getOrigin(trip.originCode);
    if (trip.transit) getSpot(city, trip.transit.leg.to);
    return trip.log.every((entry) => {
      const spot = getSpot(city, entry.spotId);
      return entry.choiceIds.every((id) => spot.choices.some((c) => c.id === id));
    });
  } catch {
    return false;
  }
}
