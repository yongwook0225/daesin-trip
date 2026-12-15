import { FLIGHT_SPEEDS, useTripStore } from '../store/useTripStore';

/** 실제 비행시간을 얼마나 압축할지 고른다. 비행 중에도 바꿀 수 있다. */
export function SpeedPicker() {
  const speed = useTripStore((s) => s.settings.speed);
  const setSpeed = useTripStore((s) => s.setSpeed);
  return (
    <div role="radiogroup" aria-label="비행 속도" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {FLIGHT_SPEEDS.map((s) => {
        const on = s.id === speed;
        return (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => setSpeed(s.id)}
            className={`min-h-14 rounded-lg border-2 px-2 py-1.5 text-center leading-tight ${on ? 'border-signal bg-signal text-ink' : 'border-line hover:bg-panel-2'}`}
          >
            <span className="block font-bold">{s.label}</span>
            <span className={`block text-xs ${on ? 'text-ink/80' : 'text-muted'}`}>{s.hint}</span>
          </button>
        );
      })}
    </div>
  );
}
