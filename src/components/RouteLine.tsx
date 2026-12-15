import { useEffect, useRef } from 'react';
import { getSpot, mainLeg, type City, type Leg } from '../data/destinations';
import type { Trip } from '../store/useTripStore';
import { MODE_LABEL } from '../utils/format';
import { ModeIcon } from './Icons';

interface Stop {
  id: string;
  name: string;
  state: 'visited' | 'current' | 'ahead';
  hidden: boolean;
  /** 이 정거장까지 타고 온(탈) 구간 */
  by: Leg | null;
}

/** 지나온 정거장은 실제 기록, 앞으로의 정거장은 골목으로 새지 않았을 때의 기본 노선이다. */
function buildStops(trip: Trip, city: City): Stop[] {
  const stops: Stop[] = trip.log.map((entry, i) => {
    const spot = getSpot(city, entry.spotId);
    const isLast = i === trip.log.length - 1;
    return {
      id: spot.id,
      name: spot.name,
      state: isLast && !trip.transit ? 'current' : 'visited',
      hidden: Boolean(spot.hidden),
      by: entry.arrivedBy,
    };
  });

  const last = trip.log.at(-1);
  if (!last) return stops;
  const spot = getSpot(city, last.spotId);
  let leg = trip.transit?.leg ?? mainLeg(spot);
  while (leg) {
    const next = getSpot(city, leg.to);
    stops.push({ id: next.id, name: next.name, state: 'ahead', hidden: Boolean(next.hidden), by: leg });
    leg = mainLeg(next);
  }
  return stops;
}

export function RouteLine({ trip, city }: { trip: Trip; city: City }) {
  const stops = buildStops(trip, city);
  const navRef = useRef<HTMLElement>(null);
  const focusIndex = trip.log.length - 1;

  // 좁은 화면에서도 지금 있는 정거장이 가운데 보이게 한다.
  useEffect(() => {
    const nav = navRef.current;
    const stop = nav?.querySelectorAll('li')[focusIndex];
    if (nav && stop) nav.scrollLeft = stop.offsetLeft + stop.offsetWidth / 2 - nav.clientWidth / 2;
  }, [focusIndex]);

  return (
    <nav ref={navRef} aria-label="여행 노선도" className="panel relative overflow-x-auto px-4 py-4 [scrollbar-width:thin]">
      <ol className="flex min-w-max justify-center">
        {stops.map((s, i) => {
          const riding = Boolean(trip.transit) && s.state === 'ahead' && stops[i - 1]?.state === 'visited';
          return (
            <li
              key={s.id}
              aria-current={s.state === 'current' ? 'step' : undefined}
              className="relative w-28 max-w-40 flex-1 shrink-0 px-1 text-center"
            >
              {s.by && (
                <>
                  <span
                    className={`absolute top-[13px] right-1/2 h-1.5 w-full ${s.state === 'ahead' ? 'opacity-30' : ''} ${riding ? 'anim-blink opacity-100' : ''}`}
                    style={{ background: city.ink }}
                  />
                  <span className="absolute top-[3px] left-0 z-1 grid size-[26px] -translate-x-1/2 place-items-center rounded-full border border-line bg-panel text-muted" title={`${MODE_LABEL[s.by.mode]} ${s.by.minutes}분`}>
                    <ModeIcon mode={s.by.mode} className="size-4" />
                  </span>
                </>
              )}
              <span
                className={`relative z-1 mx-auto block rounded-full border-[5px] ${s.state === 'current' ? 'size-8 bg-signal' : 'mt-1 size-6 bg-panel'} ${s.hidden ? 'rounded-md' : ''}`}
                style={{ borderColor: s.state === 'ahead' ? 'var(--line)' : city.ink }}
              />
              <span className={`mt-1.5 block text-sm leading-tight ${s.state === 'current' ? 'font-extrabold' : s.state === 'ahead' ? 'text-muted' : 'font-semibold'}`}>
                {s.name}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
