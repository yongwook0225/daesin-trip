import type { Airport, Choice, City, Leg, Spot } from './types';
import { osaka } from './cities/osaka';
import { tokyo } from './cities/tokyo';
import { bangkok } from './cities/bangkok';

export * from './types';

export const AIRLINE = { name: '제로항공', roman: 'ZERO AIR' };

/** 출발지. 세 곳 모두 한국 시간(UTC+9)이다. */
export const HOME_UTC_OFFSET = 9;

export const ORIGINS: Airport[] = [
  { code: 'ICN', name: '인천국제공항', city: '서울/인천', lat: 37.4602, lng: 126.4407 },
  { code: 'PUS', name: '김해국제공항', city: '부산', lat: 35.1795, lng: 128.9382 },
  { code: 'CJU', name: '제주국제공항', city: '제주', lat: 33.5113, lng: 126.4930 },
];

/** 도시를 추가하려면 cities/ 에 파일을 만들고 여기에 넣으면 된다. */
export const CITIES: City[] = [osaka, tokyo, bangkok];

export function getCity(id: string): City {
  const city = CITIES.find((c) => c.id === id);
  if (!city) throw new Error(`알 수 없는 도시: ${id}`);
  return city;
}

export function getOrigin(code: string): Airport {
  const origin = ORIGINS.find((o) => o.code === code);
  if (!origin) throw new Error(`알 수 없는 출발지: ${code}`);
  return origin;
}

export function getSpot(city: City, id: string): Spot {
  const spot = city.spots.find((s) => s.id === id);
  if (!spot) throw new Error(`${city.id}에 없는 스팟: ${id}`);
  return spot;
}

export function choiceCost(choice: Choice): number {
  return choice.items.reduce((sum, item) => sum + item.price, 0);
}

/** 그 자리에서 즐기는 일. 나머지 선택지는 다른 곳으로 나가는 길이다. */
export function activitiesOf(spot: Spot): Choice[] {
  return spot.choices.filter((c) => !c.next);
}

/** 스팟을 떠나는 길. choice가 null이면 스팟의 기본 노선이다. */
export interface Exit {
  choice: Choice | null;
  leg: Leg;
}

export function exitsOf(spot: Spot): Exit[] {
  const exits: Exit[] = spot.choices.flatMap((choice) => (choice.next ? [{ choice, leg: choice.next }] : []));
  return spot.next ? [...exits, { choice: null, leg: spot.next }] : exits;
}

/** 골목으로 새지 않았을 때 타게 되는 구간. null이면 여기서 여행을 마칠 수 있다. */
export function mainLeg(spot: Spot): Leg | null {
  return spot.next ?? spot.choices.find((c) => c.next && !c.hiddenRoute)?.next ?? null;
}

/** 두 공항 사이의 대권 거리(km) */
export function distanceKm(a: Airport, b: Airport): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)));
}
