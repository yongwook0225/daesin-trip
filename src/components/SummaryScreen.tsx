import { useState } from 'react';
import { getCity } from '../data/destinations';
import { useTripStore, type Trip } from '../store/useTripStore';
import { travelogueText } from '../utils/travelogue';
import { TravelogueCard } from './TravelogueCard';

export function SummaryScreen({ trip, onOpenArchive }: { trip: Trip; onOpenArchive: () => void }) {
  const reset = useTripStore((s) => s.reset);
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle');

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(travelogueText(trip));
      setCopy('done');
    } catch {
      setCopy('failed');
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <p className="mb-5 text-2xl font-extrabold text-on-sky sm:text-3xl">{getCity(trip.cityId).name}에서 잘 돌아왔습니다</p>
      <div className="anim-rise">
        <TravelogueCard trip={trip} level={1} />
      </div>
      <div className="panel mt-5 flex flex-wrap gap-3 p-4">
        <button type="button" onClick={reset} className="btn btn-primary flex-1">
          다음 여행 고르기
        </button>
        <button type="button" onClick={copyText} className="btn btn-ghost">
          {copy === 'done' ? '복사했습니다' : '여행기 글로 복사'}
        </button>
        <button type="button" onClick={onOpenArchive} className="btn btn-ghost">
          여권과 영수증 보기
        </button>
        {copy === 'failed' && (
          <label className="w-full text-sm">
            브라우저가 복사를 막았습니다. 아래 글을 직접 선택해 복사해 주세요.
            <textarea readOnly rows={8} value={travelogueText(trip)} className="mt-2 w-full rounded-lg border border-line bg-panel-2 p-3" />
          </label>
        )}
      </div>
    </div>
  );
}
