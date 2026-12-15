import { useEffect } from 'react';
import { HOME_UTC_OFFSET, getCity } from '../data/destinations';
import { useTripStore, type Trip } from '../store/useTripStore';
import { krw, money } from '../utils/format';
import { SKY_LABEL, ambience, formatClock, formatDate, getLocalTime, getSkyPhase, offsetLabel } from '../utils/timeAndSound';
import { useNow } from '../utils/useNow';
import { StampMark } from './Docs';

export function ArrivalScreen({ trip }: { trip: Trip }) {
  const now = useNow(1000);
  const city = getCity(trip.cityId);
  const { exchange, enterCity } = useTripStore.getState();
  const phase = getSkyPhase(getLocalTime(now, city.utcOffset).hour);

  useEffect(() => {
    const id = window.setTimeout(() => ambience.sfx('stamp'), 350);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-4xl font-extrabold tracking-tight text-on-sky sm:text-6xl">{city.name}에 도착했습니다</h1>
      <p className="mt-3 text-lg text-on-sky">
        현지 시각 <span className="dial font-bold">{formatClock(now, city.utcOffset)}</span>, 지금은 {SKY_LABEL[phase]}입니다.{' '}
        {offsetLabel(city.utcOffset, HOME_UTC_OFFSET)}.
      </p>

      <div className="mt-7 grid gap-5 md:grid-cols-[18rem_1fr]">
        {/* 여권의 한 면 */}
        <div className="anim-rise relative min-h-72 overflow-hidden rounded-xl bg-paper p-5 text-paper-text">
          <p className="text-sm text-paper-muted">사증 VISAS</p>
          <div className="absolute inset-0 grid place-items-center pt-4">
            <StampMark
              stamp={{ id: `entry-${city.id}`, label: `${city.countryLocal} 입국`, glyph: city.airport.code }}
              ink={city.ink}
              date={formatDate(now, city.utcOffset)}
              animate
              className="size-52 [animation-delay:350ms]"
            />
          </div>
        </div>

        <div className="panel p-5 sm:p-6">
          {trip.exchanged === 0 ? (
            <>
              <h2 className="text-xl font-bold">얼마나 환전할까요?</h2>
              <p className="mt-1 text-muted">모자라면 여행 중에 비상금 봉투를 열 수 있습니다.</p>
              <div className="mt-4 grid gap-2.5">
                {city.budgets.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      exchange(b.id);
                      ambience.sfx('coin');
                    }}
                    className="flex items-center justify-between gap-3 rounded-xl border-2 border-line px-4 py-3 text-left hover:border-signal hover:bg-panel-2"
                  >
                    <span className="text-lg font-bold">{b.label}</span>
                    <span className="text-right">
                      <span className="dial block text-xl font-bold">{money(b.amount, city.currency)}</span>
                      <span className="block text-sm text-muted">{krw(b.amount, city.currency)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="anim-rise">
              <h2 className="text-xl font-bold">지갑이 준비됐습니다</h2>
              <p className="dial mt-2 text-4xl font-bold">{money(trip.wallet, city.currency)}</p>
              <p className="mt-1 text-muted">{krw(trip.wallet, city.currency)} (앱에 고정된 참고 환율)</p>
              <button type="button" onClick={enterCity} className="btn btn-primary mt-6 w-full text-lg">
                입국장으로 나가기
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
