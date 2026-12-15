import { getCity, getOrigin, getSpot, type City, type Spot } from '../data/destinations';
import { tripSpent, type Trip } from '../store/useTripStore';
import { MODE_LABEL, duration, krw, money } from './format';
import { formatClock, formatDate } from './timeAndSound';

export interface TravelogueStop {
  spot: Spot;
  time: string;
  travel: string | null;
  highlights: string[];
  cost: number;
}

export interface Travelogue {
  city: City;
  title: string;
  date: string;
  originName: string;
  stops: TravelogueStop[];
  spent: number;
  transport: number;
  local: number;
  topSpend: { title: string; total: number } | null;
}

/** 저장된 여행 기록을 요약 카드와 공유용 글이 함께 쓰는 형태로 정리한다. */
export function summarize(trip: Trip): Travelogue {
  const city = getCity(trip.cityId);
  const stops = trip.log.map((entry): TravelogueStop => {
    const spot = getSpot(city, entry.spotId);
    const by = entry.arrivedBy;
    return {
      spot,
      time: formatClock(entry.arrivedAt, city.utcOffset),
      travel: by ? `${by.mode === 'walk' ? MODE_LABEL.walk : by.line} ${duration(by.minutes)}` : null,
      highlights: entry.choiceIds.flatMap((id) => spot.choices.find((c) => c.id === id)?.highlight ?? []),
      cost: entry.cost,
    };
  });

  const spent = tripSpent(trip);
  // 공항 스팟의 선택지는 모두 시내로 들어가는 교통편이다.
  const airportFare = trip.log[0]?.cost ?? 0;
  const transport = airportFare + trip.docs.filter((d) => d.kind === 'ticket').reduce((n, d) => n + d.total, 0);
  const top = trip.docs
    .filter((d) => d.kind === 'receipt' && d.total > 0)
    .sort((a, b) => b.total - a.total)[0];

  return {
    city,
    title: `${city.name}, ${stops.length}곳을 지나온 여행`,
    date: formatDate(trip.startedAt, city.utcOffset),
    originName: getOrigin(trip.originCode).city,
    stops,
    spent,
    transport,
    local: spent - transport,
    topSpend: top ? { title: top.title, total: top.total } : null,
  };
}

export function travelogueText(trip: Trip): string {
  const t = summarize(trip);
  return [
    `${t.title} (${t.date})`,
    `${t.originName} → ${t.city.airport.name}, ${trip.flight.flightNo}, 좌석 ${trip.seat}`,
    '',
    ...t.stops.map((s, i) => {
      const cost = s.cost > 0 ? ` (${money(s.cost, t.city.currency)})` : '';
      return `${i + 1}. ${s.spot.name}${s.highlights.length ? `: ${s.highlights.join(', ')}` : ''}${cost}`;
    }),
    '',
    `쓴 돈 ${money(t.spent, t.city.currency)} (${krw(t.spent, t.city.currency)}), 스탬프 ${trip.stamps.length}개`,
    '대신여행에서 다녀온 가상 여행입니다.',
  ].join('\n');
}
