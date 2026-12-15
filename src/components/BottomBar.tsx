import { useState } from 'react';
import { useTripStore, type Settings } from '../store/useTripStore';
import { SOUNDSCAPES } from '../utils/soundscapes';
import { SKY_LABEL } from '../utils/timeAndSound';

const SKY_OPTIONS: { id: Settings['sky']; label: string }[] = [
  { id: 'auto', label: '현지 시각 그대로' },
  ...(['dawn', 'day', 'dusk', 'night'] as const).map((id) => ({ id, label: SKY_LABEL[id] })),
];

export function BottomBar({ scene }: { scene: string }) {
  return (
    <footer className="mx-auto w-full max-w-6xl px-4 pb-8 sm:px-6">
      <SettingsPanel scene={scene} />
    </footer>
  );
}

/** 하늘과 소리 설정, 여행 그만두기. 3D 화면에서는 설정 단추 안에 들어간다. */
export function SettingsPanel({ scene }: { scene: string }) {
  const settings = useTripStore((s) => s.settings);
  const updateSettings = useTripStore((s) => s.updateSettings);
  const reset = useTripStore((s) => s.reset);
  const traveling = useTripStore((s) => s.trip !== null && s.trip.phase !== 'SUMMARY' && s.trip.phase !== 'DEPARTURE');
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="panel flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3 text-sm">
      <label className="flex items-center gap-2 font-semibold">
        하늘
        <select
          value={settings.sky}
          onChange={(e) => {
            updateSettings({ sky: e.target.value as Settings['sky'] });
            // 고른 뒤 바로 다시 걸을 수 있게 초점을 놓아준다.
            e.target.blur();
          }}
          className="min-h-10 rounded-lg border border-line bg-panel-2 px-2 font-normal"
        >
          {SKY_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-h-10 items-center gap-2 font-semibold">
        <input type="checkbox" checked={settings.sound} onChange={(e) => updateSettings({ sound: e.target.checked })} className="size-5 accent-signal" />
        배경 소리
      </label>
      {settings.sound && (
        <label className="flex flex-wrap items-center gap-2">
          {SOUNDSCAPES[scene].label}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
            aria-label="소리 크기"
            className="w-28 accent-signal"
          />
        </label>
      )}
      <p className="text-muted">가격과 소요 시간은 참고용이며 실제와 다를 수 있습니다.</p>
      {traveling && (
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {confirming ? (
            <>
              <span>여기까지의 기록이 사라집니다.</span>
              <button type="button" onClick={() => setConfirming(false)} className="btn btn-ghost">
                계속 여행하기
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirming(false);
                  reset();
                }}
                className="btn bg-[#b3261e] text-white hover:bg-[#98201a]"
              >
                그만두기
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="min-h-10 font-semibold underline underline-offset-4">
              이 여행 그만두기
            </button>
          )}
        </div>
      )}
    </div>
  );
}
