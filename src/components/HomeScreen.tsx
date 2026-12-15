import { useCallback, useState } from 'react';
import { CITIES, HOME_UTC_OFFSET, ORIGINS, distanceKm, getCity, getOrigin } from '../data/destinations';
import { useTripStore } from '../store/useTripStore';
import { duration } from '../utils/format';
import { SKY_LABEL, formatClock, getLocalTime, getSkyPhase, offsetLabel, type SkyPhase } from '../utils/timeAndSound';
import { useNow } from '../utils/useNow';
import { PlaneIcon } from './Icons';
import { Stage3D, type Three } from './Stage3D';

interface Props {
  cityId: string;
  sky: SkyPhase;
  onSelectCity: (cityId: string) => void;
}

export function HomeScreen({ cityId, sky, onSelectCity }: Props) {
  const now = useNow(1000);
  const issueTicket = useTripStore((s) => s.issueTicket);
  const [originCode, setOriginCode] = useState('ICN');

  const city = getCity(cityId);
  const origin = getOrigin(originCode);
  const route = city.flights[originCode];
  const preview = useCallback(
    (three: Three) => three.createPreview({ city, spot: city.spots.find((s) => s.scene === city.coverScene)!, sky }),
    [city, sky],
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_23rem] lg:items-start lg:gap-10">
      <div className="min-w-0">
        <h1 className="text-4xl leading-[1.15] font-extrabold tracking-tight text-balance text-on-sky sm:text-5xl lg:text-6xl">
          몸은 여기 두고,
          <br />
          여행만 다녀오세요
        </h1>
        <p className="mt-4 max-w-[34rem] text-lg text-on-sky">
          실제 공항에서 내려 실제 노선을 타고 실제 골목을 걷습니다. 도착지의 하늘은 지금 그곳의 시각입니다.
        </p>

        <section aria-label="출발 안내판" className="mt-8 overflow-hidden rounded-2xl bg-ink text-white">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-signal px-4 py-3 text-ink sm:px-5">
            <h2 className="flex items-center gap-2 text-xl font-extrabold">
              <PlaneIcon className="size-6" /> 출발
            </h2>
            <div role="radiogroup" aria-label="출발 공항" className="flex rounded-lg bg-ink/12 p-1">
              {ORIGINS.map((o) => (
                <button
                  key={o.code}
                  type="button"
                  role="radio"
                  aria-checked={o.code === originCode}
                  aria-label={o.name}
                  onClick={() => setOriginCode(o.code)}
                  className={`min-h-10 rounded-md px-3 text-sm font-bold ${o.code === originCode ? 'bg-ink text-white' : 'hover:bg-ink/10'}`}
                >
                  {o.city}
                </button>
              ))}
            </div>
          </div>

          <ul>
            {CITIES.map((c) => {
              const r = c.flights[originCode];
              const selected = c.id === cityId;
              const phase = getSkyPhase(getLocalTime(now, c.utcOffset).hour);
              return (
                <li key={c.id} className="border-t border-white/12 first:border-t-0">
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSelectCity(c.id)}
                    className={`grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-4 text-left transition-colors sm:grid-cols-[9.5rem_1fr_7rem] sm:px-5 ${selected ? 'bg-white/14' : 'hover:bg-white/7'}`}
                  >
                    <span className="flex items-center gap-3">
                      <span className={`h-9 w-1.5 rounded-full ${selected ? 'bg-signal' : 'bg-white/20'}`} />
                      <span>
                        <span className="block text-2xl leading-tight font-extrabold">{c.name}</span>
                        <span className="block text-sm text-white/70">
                          {c.country} <span className="dial">{c.airport.code}</span>
                        </span>
                      </span>
                    </span>
                    <span className="order-last col-span-2 pl-[1.15rem] text-sm text-white/80 sm:order-none sm:col-span-1 sm:pl-0 sm:text-base">
                      {r ? (
                        <>
                          <span className="dial mr-3 text-signal">{r.flightNo}</span>
                          {duration(r.minutes)} 비행
                        </>
                      ) : (
                        `${origin.city}에서 가는 직항이 없습니다`
                      )}
                    </span>
                    <span className="text-right">
                      <span className="dial block text-2xl leading-tight font-bold">{formatClock(now, c.utcOffset)}</span>
                      <span className="block text-sm text-white/70">지금 {SKY_LABEL[phase]}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section aria-label={`${city.name} 미리보기`} className="panel overflow-hidden lg:mt-2">
        {/* 기내 창문 너머로 본 도착지 */}
        <div className="bg-panel-2 px-10 py-7">
          <div className="mx-auto aspect-[3/4] max-h-80 overflow-hidden rounded-[42%/34%] border-[10px] border-panel shadow-[inset_0_0_0_2px_var(--line),0_0_0_2px_var(--line)]">
            <Stage3D create={preview} label={`${city.name}의 풍경`} loading="" className="size-full" />
          </div>
        </div>
        <div className="p-5">
          <p className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold">{city.name}</span>
            <span className="text-lg text-muted">{city.localName}</span>
          </p>
          <p className="mt-2">{city.tagline}</p>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted">도착</dt>
            <dd className="font-semibold">{city.airport.name}</dd>
            <dt className="text-muted">시차</dt>
            <dd className="font-semibold">{offsetLabel(city.utcOffset, HOME_UTC_OFFSET)}</dd>
            <dt className="text-muted">거리</dt>
            <dd className="font-semibold">{distanceKm(origin, city.airport).toLocaleString()}km</dd>
          </dl>
          <button type="button" disabled={!route} onClick={() => issueTicket(cityId, originCode)} className="btn btn-primary mt-5 w-full text-lg">
            {route ? `${city.name}행 탑승권 받기` : '다른 출발지를 골라 주세요'}
          </button>
        </div>
      </section>
    </div>
  );
}
