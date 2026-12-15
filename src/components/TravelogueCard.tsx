import type { Trip } from '../store/useTripStore';
import { krw, money } from '../utils/format';
import { getLocalTime, getSkyPhase } from '../utils/timeAndSound';
import { summarize } from '../utils/travelogue';
import { StampMark } from './Docs';
import { SpotVisual } from './SpotVisual';

/** 다녀온 길, 쓴 돈, 고른 장면을 한 장에 모은 여행기 */
export function TravelogueCard({ trip, level = 2 }: { trip: Trip; level?: 1 | 2 }) {
  const t = summarize(trip);
  const { currency, ink } = t.city;
  const Heading = level === 1 ? 'h1' : 'h2';
  const Sub = level === 1 ? 'h2' : 'h3';
  const last = t.stops.at(-1);
  // 표지는 마지막 장소에 도착한 시각의 하늘로 남는다.
  const coverSky = getSkyPhase(getLocalTime(trip.log.at(-1)?.arrivedAt ?? trip.startedAt, t.city.utcOffset).hour);
  const transportRatio = t.spent > 0 ? (t.transport / t.spent) * 100 : 0;

  return (
    <article className="overflow-hidden rounded-2xl bg-paper text-paper-text">
      {last && (
        <SpotVisual spot={last.spot} city={t.city} sky={coverSky} className="aspect-[16/10] sm:aspect-[2/1]" />
      )}
      <header className="px-5 py-4 text-white sm:px-7" style={{ background: ink }}>
        <Heading className="text-2xl leading-tight font-extrabold sm:text-3xl">{t.title}</Heading>
        <p className="mt-1 text-white/90">
          <span className="dial">{t.date}</span>, {t.originName}에서 출발
        </p>
      </header>

      <div className="grid gap-7 p-5 sm:p-7 md:grid-cols-[1.35fr_1fr]">
        <section>
          <Sub className="mb-4 text-lg font-bold">다녀온 길</Sub>
          <ol>
            {t.stops.map((s, i) => (
              <li key={s.spot.id} className="relative pb-5 pl-8 last:pb-0">
                {i < t.stops.length - 1 && (
                  <span className="absolute top-3 -bottom-3 left-[8px] w-1" style={{ background: ink }} />
                )}
                <span
                  className={`absolute top-1 left-0 size-5 border-4 bg-paper ${s.spot.hidden ? 'rounded' : 'rounded-full'}`}
                  style={{ borderColor: ink }}
                />
                {s.travel && <p className="text-sm text-paper-muted">{s.travel}</p>}
                <p className="flex items-baseline justify-between gap-3">
                  <span className="font-bold">
                    {s.spot.name}
                    {s.spot.hidden && <span className="ml-2 text-sm font-semibold text-paper-muted">골목 루트</span>}
                  </span>
                  <span className="dial text-sm text-paper-muted">{s.time}</span>
                </p>
                {s.highlights.map((h) => (
                  <p key={h} className="mt-0.5 leading-relaxed">
                    {h}
                  </p>
                ))}
              </li>
            ))}
          </ol>
        </section>

        <div className="space-y-7">
          <section>
            <Sub className="text-lg font-bold">쓴 돈</Sub>
            <p className="dial mt-1 text-3xl font-bold">{money(t.spent, currency)}</p>
            <p className="text-sm text-paper-muted">{krw(t.spent, currency)}</p>
            {t.spent > 0 && (
              <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                <span style={{ width: `${transportRatio}%`, background: ink }} />
                <span className="flex-1 bg-signal" />
              </div>
            )}
            <dl className="mt-3 space-y-1.5 text-sm">
              {[
                { k: '교통', v: t.transport, color: ink },
                { k: '먹고 보고 산 것', v: t.local, color: '#ffc61a' },
                { k: '남은 돈', v: trip.wallet, color: undefined },
              ].map((row) => (
                <div key={row.k} className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2">
                    <span
                      className={`size-3 rounded-sm ${row.color ? '' : 'border border-paper-line'}`}
                      style={{ background: row.color }}
                    />
                    {row.k}
                  </dt>
                  <dd className="dial font-bold">{money(row.v, currency)}</dd>
                </div>
              ))}
            </dl>
            {t.topSpend && (
              <p className="mt-3 border-t border-paper-line pt-3 text-sm">
                가장 큰 지출은 {t.topSpend.title}, {money(t.topSpend.total, currency)}
              </p>
            )}
          </section>

          <section>
            <Sub className="text-lg font-bold">스탬프 {trip.stamps.length}개</Sub>
            <div className="mt-2 grid grid-cols-4 gap-1">
              {trip.stamps.map((s) => (
                <StampMark key={s.id} stamp={s} ink={ink} bonus={s.bonus} className="w-full" />
              ))}
            </div>
          </section>
        </div>
      </div>
    </article>
  );
}
