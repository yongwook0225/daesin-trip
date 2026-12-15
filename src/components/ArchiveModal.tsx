import { useEffect, useMemo, useRef, useState } from 'react';
import { CITIES, getCity, type City } from '../data/destinations';
import { useTripStore, type StampRecord, type Trip, type TripDoc } from '../store/useTripStore';
import { formatDate } from '../utils/timeAndSound';
import { DocCard, StampMark } from './Docs';
import { CloseIcon } from './Icons';
import { TravelogueCard } from './TravelogueCard';

type Tab = 'passport' | 'docs' | 'logs';

const TABS: { id: Tab; label: string }[] = [
  { id: 'passport', label: '여권' },
  { id: 'docs', label: '영수증·티켓' },
  { id: 'logs', label: '여행기' },
];

export function ArchiveModal({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>('passport');
  const trip = useTripStore((s) => s.trip);
  const history = useTripStore((s) => s.history);

  // 끝난 여행은 이미 history에 들어 있으므로 진행 중인 여행만 더한다.
  const trips = useMemo(() => (trip && trip.phase !== 'SUMMARY' ? [trip, ...history] : history), [trip, history]);

  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
      dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-label="여행 보관함"
      className="m-auto h-[min(92dvh,60rem)] max-h-none w-[min(96vw,66rem)] max-w-none overflow-hidden rounded-2xl bg-panel p-0 text-fg"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-2 bg-ink py-2 pr-2 pl-3 text-white sm:pl-5">
          <div role="tablist" aria-label="보관함" className="flex">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls="archive-panel"
                onClick={() => setTab(t.id)}
                className={`min-h-11 rounded-lg px-3 font-bold sm:px-4 ${tab === t.id ? 'bg-signal text-ink' : 'text-white/80 hover:bg-white/10'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-white/10">
            <CloseIcon className="size-6" />
          </button>
        </div>
        <div role="tabpanel" id="archive-panel" aria-labelledby={`tab-${tab}`} className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain p-4 sm:p-6">
          {tab === 'passport' && <PassportTab trips={trips} />}
          {tab === 'docs' && <DocsTab trips={trips} />}
          {tab === 'logs' && <LogsTab history={history} />}
        </div>
      </div>
    </dialog>
  );
}

/* ---------- 여권 ---------- */

function PassportTab({ trips }: { trips: Trip[] }) {
  return (
    <div className="space-y-6">
      {CITIES.map((city) => (
        <PassportPage key={city.id} city={city} trips={trips.filter((t) => t.cityId === city.id)} />
      ))}
    </div>
  );
}

function PassportPage({ city, trips }: { city: City; trips: Trip[] }) {
  // 같은 도장을 여러 번 받았다면 처음 받은 날짜를 남긴다.
  const collected = new Map<string, StampRecord>();
  const newestFirst = trips.flatMap((t) => t.stamps).sort((a, b) => b.at - a.at);
  for (const s of newestFirst) collected.set(s.id, s);

  const got = city.spots.filter((s) => collected.has(s.stamp.id)).length;
  const bonusTotal = city.spots.flatMap((s) => s.choices).filter((c) => c.bonusStamp).length;
  const bonus = [...collected.values()].filter((s) => s.bonus);

  return (
    <section className="overflow-hidden rounded-2xl bg-paper text-paper-text">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-3 text-white" style={{ background: city.ink }}>
        <h2 className="text-xl font-extrabold">
          {city.name} <span className="font-semibold text-white/85">{city.localName}</span>
        </h2>
        <p className="text-sm font-semibold">
          {trips.length > 0 ? `${trips.length}번 방문, ` : ''}장소 {got}/{city.spots.length}, 특별 {bonus.length}/{bonusTotal}
        </p>
      </header>
      <ul className="grid grid-cols-3 gap-x-2 gap-y-4 p-5 sm:grid-cols-5 lg:grid-cols-8">
        {city.spots.map((spot) => {
          const stamp = collected.get(spot.stamp.id);
          return (
            <li key={spot.id} className="text-center">
              {stamp ? (
                <StampMark stamp={stamp} ink={city.ink} date={formatDate(stamp.at, city.utcOffset)} className="mx-auto w-full max-w-28" />
              ) : (
                <div
                  className={`mx-auto grid aspect-square w-full max-w-28 scale-90 place-items-center border-2 border-dashed border-paper-line text-sm text-paper-muted ${spot.hidden ? 'rounded-2xl' : 'rounded-full'}`}
                >
                  {spot.hidden ? '숨은 골목' : '아직'}
                </div>
              )}
              <p className="mt-1.5 text-sm leading-tight">{stamp || !spot.hidden ? spot.name : '?'}</p>
            </li>
          );
        })}
      </ul>
      {bonus.length > 0 && (
        <div className="border-t border-dashed border-paper-line px-5 py-4">
          <h3 className="font-bold">특별 스탬프</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {bonus.map((s) => (
              <li key={s.id}>
                <StampMark stamp={s} ink={city.ink} bonus className="size-24" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/* ---------- 영수증·티켓 ---------- */

type KindId = 'all' | 'boarding' | 'ticket' | 'receipt';

const KINDS: { id: KindId; label: string; match: (d: TripDoc) => boolean }[] = [
  { id: 'all', label: '전부', match: () => true },
  { id: 'boarding', label: '탑승권', match: (d) => d.kind === 'boarding' },
  { id: 'ticket', label: '승차권', match: (d) => d.kind === 'ticket' },
  { id: 'receipt', label: '영수증', match: (d) => d.kind === 'receipt' || d.kind === 'exchange' },
];

function DocsTab({ trips }: { trips: Trip[] }) {
  const [kindId, setKindId] = useState<KindId>('all');
  const kind = KINDS.find((k) => k.id === kindId)!;
  const groups = trips
    .map((trip) => ({ trip, docs: trip.docs.filter(kind.match).reverse() }))
    .filter((g) => g.docs.length > 0);

  return (
    <div>
      <div role="radiogroup" aria-label="종류" className="flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={k.id === kindId}
            onClick={() => setKindId(k.id)}
            className={`min-h-10 rounded-lg border-2 px-4 font-bold ${k.id === kindId ? 'border-signal bg-signal text-ink' : 'border-line hover:bg-panel-2'}`}
          >
            {k.label}
          </button>
        ))}
      </div>
      {groups.length === 0 ? (
        <p className="py-16 text-center text-lg text-muted">아직 모은 것이 없습니다. 탑승하면 첫 탑승권이 여기에 들어옵니다.</p>
      ) : (
        groups.map(({ trip, docs }) => {
          const city = getCity(trip.cityId);
          return (
            <section key={trip.id} className="mt-6">
              <h2 className="mb-3 text-lg font-bold">
                {city.name}{' '}
                <span className="font-normal text-muted">
                  {formatDate(trip.startedAt, city.utcOffset)}, {docs.length}장
                </span>
              </h2>
              <div className="columns-1 gap-4 rounded-xl bg-panel-2 p-4 sm:columns-2 lg:columns-3">
                {docs.map((doc) => (
                  <div key={doc.id} className="mb-4 break-inside-avoid">
                    <DocCard doc={doc} trip={trip} />
                  </div>
                ))}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}

/* ---------- 여행기 ---------- */

function LogsTab({ history }: { history: Trip[] }) {
  const removeHistory = useTripStore((s) => s.removeHistory);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (history.length === 0) {
    return (
      <p className="py-16 text-center text-lg text-muted">
        아직 끝까지 다녀온 여행이 없습니다. 마지막 장소에서 여행을 마치면 여행기가 남습니다.
      </p>
    );
  }
  return (
    <div className="space-y-8">
      {history.map((trip) => (
        <div key={trip.id} className="rounded-2xl bg-panel-2 p-2 sm:p-3">
          <TravelogueCard trip={trip} />
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 sm:pt-3">
            {confirmId === trip.id ? (
              <>
                <p className="mr-auto pl-2 text-sm">이 여행의 스탬프와 영수증도 함께 지워집니다.</p>
                <button type="button" onClick={() => setConfirmId(null)} className="btn btn-ghost">
                  그대로 두기
                </button>
                <button type="button" onClick={() => removeHistory(trip.id)} className="btn bg-[#b3261e] text-white hover:bg-[#98201a]">
                  지우기
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirmId(trip.id)} className="btn btn-ghost">
                이 여행 지우기
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
