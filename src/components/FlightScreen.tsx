import { useCallback, useEffect, useRef, useState } from 'react';
import { HOME_UTC_OFFSET, distanceKm, getCity, getOrigin, type AmbienceId } from '../data/destinations';
import { flightElapsed, flightRate, useTripStore, type Trip } from '../store/useTripStore';
import { duration } from '../utils/format';
import { ambience, formatClock, type SkyPhase } from '../utils/timeAndSound';
import { useNow } from '../utils/useNow';
import { SettingsPanel } from './BottomBar';
import { Hud, HudMenu, HudTop, NamePlate } from './Hud';
import { PlaneIcon } from './Icons';
import { SpeedPicker } from './SpeedPicker';
import { Stage3D, type Three } from './Stage3D';

const STAGES = [
  { until: 0.08, name: '이륙', notice: '좌석 벨트를 매 주세요. 창문 덮개는 열어 두셔도 좋습니다.' },
  { until: 0.2, name: '상승', notice: '귀가 먹먹하면 침을 한 번 삼켜 보세요. 곧 구름 위로 올라갑니다.' },
  { until: 0.5, name: '순항', notice: '좌석 벨트 표시등이 꺼졌습니다. 음료 카트가 지나갑니다.' },
  { until: 0.78, name: '순항', notice: '기내 조명을 낮추었습니다. 구름을 세다 잠들어도 깨워 드립니다.' },
  { until: 0.93, name: '하강', notice: '고도를 낮추고 있습니다. 등받이와 테이블을 제자리로 돌려 주세요.' },
  { until: 1.01, name: '착륙', notice: '곧 활주로에 닿습니다. 휴대전화는 아직 꺼내지 말아 주세요.' },
];

function altitude(progress: number): number {
  const climb = Math.min(1, progress / 0.2);
  const descent = Math.min(1, (1 - progress) / 0.22);
  return Math.round((Math.min(climb, descent) * 11300) / 50) * 50;
}

export function FlightScreen({ trip, sky, sound }: { trip: Trip; sky: SkyPhase; sound: AmbienceId }) {
  const now = useNow(200);
  const city = getCity(trip.cityId);
  const origin = getOrigin(trip.originCode);
  const { land, skipFlight, orderCabinService } = useTripStore.getState();

  const { flight } = trip;
  const elapsed = flightElapsed(flight, now);
  const progress = elapsed / flight.minutes;
  const remaining = flight.minutes - elapsed;
  const realSeconds = Math.ceil(remaining / flightRate(flight.speed, flight.minutes));
  const stageIndex = STAGES.findIndex((s) => progress < s.until);
  const stage = STAGES[stageIndex];
  const alt = altitude(progress);
  const speed = Math.round((260 + 620 * Math.min(1, alt / 9000)) / 10) * 10;
  const service = city.cabinServices.find((s) => s.id === flight.serviceId);

  useEffect(() => {
    if (progress >= 1) land();
  }, [progress, land]);

  const previousStage = useRef(stageIndex);
  useEffect(() => {
    if (previousStage.current !== stageIndex) ambience.sfx('chime');
    previousStage.current = stageIndex;
  }, [stageIndex]);

  const [open, setOpen] = useState(true);
  // 장면은 매 프레임 저장된 비행 기록에서 직접 진행률을 읽는다. 속도를 바꿔도 다시 만들지 않는다.
  const create = useCallback(
    (three: Three) =>
      three.createFlight({
        city,
        sky,
        progress: () => {
          const f = useTripStore.getState().trip?.flight;
          return f ? flightElapsed(f, Date.now()) / f.minutes : 1;
        },
      }),
    [city, sky],
  );

  return (
    <>
      <Stage3D create={create} label={`${origin.city}에서 ${city.name}까지 날아가는 비행기`} loading="탑승구를 닫는 중입니다" className="size-full" />
      <Hud>
        <HudTop>
          <NamePlate
            title={`${city.name}까지 ${duration(remaining)}`}
            sub={`실제로는 ${realSeconds >= 60 ? `${Math.floor(realSeconds / 60)}분 ${realSeconds % 60}초` : `${realSeconds}초`} 뒤 도착`}
            tag={stage?.name}
            city={city}
            open={open}
            onToggle={() => setOpen(!open)}
          >
            <div className="p-4 leading-relaxed sm:p-5">
              <p key={stageIndex} className="anim-rise font-semibold" aria-live="polite">
                {stage?.notice}
              </p>
              <p className="mt-2 text-sm text-muted">
                한국은 지금 {formatClock(now, HOME_UTC_OFFSET)}, 좌석은 {trip.seat}입니다.
              </p>
            </div>
          </NamePlate>
          <HudMenu
            items={[
              {
                id: 'drink',
                label: '음료 카트',
                hot: !service,
                content: (
                  <section className="panel p-4 sm:p-5">
                    {service ? (
                      <>
                        <h2 className="text-lg font-bold">{service.title}</h2>
                        <p className="mt-1 leading-relaxed">{service.line}</p>
                      </>
                    ) : (
                      <>
                        <h2 className="text-lg font-bold">음료 카트가 왔습니다</h2>
                        <p className="mt-1 text-muted">하나만 고를 수 있습니다. 무료입니다.</p>
                        <div className="mt-3 grid gap-2">
                          {city.cabinServices.map((s) => (
                            <button key={s.id} type="button" onClick={() => orderCabinService(s.id)} className="btn btn-ghost justify-start text-left">
                              {s.title}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </section>
                ),
              },
              {
                id: 'speed',
                label: '비행 속도',
                content: (
                  <section className="panel p-4">
                    <SpeedPicker />
                  </section>
                ),
              },
              { id: 'settings', label: '설정', content: <SettingsPanel scene={sound} /> },
            ]}
          />
        </HudTop>

        <div className="pointer-events-auto mx-auto mt-auto w-full max-w-4xl rounded-[18px] bg-ink/92 p-4 text-white shadow-2xl sm:px-6">
          <div className="dial flex items-center gap-3 text-lg font-bold">
            <span>{origin.code}</span>
            <div
              role="progressbar"
              aria-label="비행 진행률"
              aria-valuenow={Math.round(progress * 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="relative h-1.5 flex-1 rounded-full bg-white/20"
            >
              <div className="h-full rounded-full bg-signal transition-[width] duration-200 ease-linear" style={{ width: `${progress * 100}%` }} />
              <span
                className="absolute top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ink transition-[left] duration-200 ease-linear"
                style={{ left: `${progress * 100}%` }}
              >
                <PlaneIcon className="size-6" />
              </span>
            </div>
            <span>{city.airport.code}</span>
          </div>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
              {[
                ['고도', `${alt.toLocaleString()}m`],
                ['대지속도', `${speed}km/h`],
                ['남은 거리', `${Math.round(distanceKm(origin, city.airport) * (1 - progress)).toLocaleString()}km`],
                [`${city.name} 시각`, formatClock(now, city.utcOffset)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-sm text-white/70">{k}</dt>
                  <dd className="dial text-lg font-bold whitespace-nowrap text-signal sm:text-xl">{v}</dd>
                </div>
              ))}
            </dl>
            <button type="button" onClick={skipFlight} className="btn bg-white/12 text-white hover:bg-white/20 max-sm:w-full">
              자고 일어나니 도착
            </button>
          </div>
        </div>
      </Hud>
    </>
  );
}
