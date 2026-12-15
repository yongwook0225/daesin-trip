import { getCity } from '../data/destinations';
import { useTripStore } from '../store/useTripStore';
import { money } from '../utils/format';
import { formatClock } from '../utils/timeAndSound';
import { useNow } from '../utils/useNow';
import { PassportIcon, PlaneIcon, SoundIcon } from './Icons';

export function TopBar({ cityId, onOpenArchive }: { cityId: string; onOpenArchive: () => void }) {
  const now = useNow(1000);
  const trip = useTripStore((s) => s.trip);
  const sound = useTripStore((s) => s.settings.sound);
  const updateSettings = useTripStore((s) => s.updateSettings);
  const stampCount = trip?.stamps.length ?? 0;
  const city = getCity(cityId);

  return (
    <header className="sticky top-0 z-20 bg-ink text-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:gap-5 sm:px-6">
        <p className="flex items-center gap-2 text-lg font-extrabold">
          <span className="grid size-8 place-items-center rounded-lg bg-signal text-ink">
            <PlaneIcon className="size-5" />
          </span>
          <span className="max-sm:sr-only">대신여행</span>
        </p>
        <p className="flex items-baseline gap-2 whitespace-nowrap">
          <span className="text-sm text-white/75">{city.name}</span>
          <span className="dial text-xl font-bold text-signal">{formatClock(now, city.utcOffset)}</span>
        </p>
        {trip && trip.exchanged > 0 && trip.phase !== 'SUMMARY' && (
          <p className="flex items-baseline gap-2 whitespace-nowrap">
            <span className="text-sm text-white/75 max-sm:sr-only">지갑</span>
            <span className="dial font-bold sm:text-lg">{money(trip.wallet, city.currency)}</span>
          </p>
        )}
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            aria-pressed={sound}
            aria-label="배경 소리"
            onClick={() => updateSettings({ sound: !sound })}
            className={`flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2.5 font-semibold hover:bg-white/10 ${sound ? 'text-signal' : ''}`}
          >
            <SoundIcon on={sound} className="size-6" />
            <span className="max-sm:hidden">소리 {sound ? '켜짐' : '꺼짐'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenArchive}
            aria-label={`여권 열기, 이번 여행 스탬프 ${stampCount}개`}
            className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2.5 font-semibold hover:bg-white/10"
          >
            <PassportIcon className="size-6" />
            <span className="max-sm:hidden">여권</span>
            {stampCount > 0 && <span className="dial rounded-md bg-signal px-1.5 text-sm font-bold text-ink">{stampCount}</span>}
          </button>
        </div>
      </div>
    </header>
  );
}
