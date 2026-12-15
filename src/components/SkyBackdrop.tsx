import { memo } from 'react';
import type { SkyPhase } from '../utils/timeAndSound';

interface Props {
  sky: SkyPhase;
  /** 소수점을 포함한 현지 시(0~24) */
  hour: number;
}

const CLOUDS = [
  { top: '9%', scale: 1.1, speed: '160s', delay: '-40s' },
  { top: '24%', scale: 0.7, speed: '210s', delay: '-150s' },
  { top: '41%', scale: 1.5, speed: '260s', delay: '-90s' },
];

/** 화면 전체의 배경. 해와 달은 현지 시각에 맞는 자리에 떠 있다. */
export const SkyBackdrop = memo(function SkyBackdrop({ sky, hour }: Props) {
  const isNight = sky === 'night';
  const t = isNight ? ((hour + 24 - 19) % 24) / 10 : (hour - 5) / 14;
  const clamped = Math.min(1, Math.max(0, t));
  // 왼쪽 위의 제목을 가리지 않도록 오른쪽 하늘에서만 움직인다.
  const x = 62 + clamped * 32;
  const y = 64 - Math.sin(clamped * Math.PI) * 54;

  return (
    <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(to bottom, var(--sky-1), var(--sky-2) 55%, var(--sky-3))' }}
      />
      {isNight && (
        <svg className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice" viewBox="0 0 1000 600">
          {Array.from({ length: 90 }, (_, i) => (
            <circle key={i} cx={(i * 277.3) % 1000} cy={(i * 131.7) % 430} r={i % 7 ? 0.8 : 1.5} fill="#fff" opacity={0.25 + (i % 5) * 0.14} />
          ))}
        </svg>
      )}
      <div
        className="absolute size-24 max-sm:opacity-40 -translate-x-1/2 -translate-y-1/2 rounded-full transition-[left,top] duration-1000"
        style={{
          left: `${x}%`,
          top: `${y}%`,
          background: isNight ? '#f3efdc' : sky === 'day' ? '#fffbe6' : '#ffe0a3',
          boxShadow: isNight ? '0 0 60px 8px rgb(243 239 220 / .22)' : '0 0 120px 40px rgb(255 240 190 / .55)',
          scale: isNight ? '0.6' : '1',
        }}
      />
      {CLOUDS.map((c) => (
        <div key={c.top} className="anim-drift absolute left-0 w-[200%]" style={{ top: c.top, '--speed': c.speed, animationDelay: c.delay } as React.CSSProperties}>
          <svg viewBox="0 0 2000 160" className="w-full" style={{ opacity: sky === 'day' ? 0.5 : isNight ? 0.1 : 0.2 }}>
            {[0, 1000].map((dx) => (
              <g key={dx} transform={`translate(${dx} 0)`} fill="#fff">
                <g transform={`translate(260 90) scale(${c.scale})`}>
                  <path d="M-110 20q-34 0-34-20t34-22q8-34 48-34 26-26 62-8 40-12 54 24 46-2 46 30t-40 30z" />
                </g>
                <g transform={`translate(760 60) scale(${c.scale * 0.6})`}>
                  <path d="M-110 20q-34 0-34-20t34-22q8-34 48-34 26-26 62-8 40-12 54 24 46-2 46 30t-40 30z" />
                </g>
              </g>
            ))}
          </svg>
        </div>
      ))}
    </div>
  );
});
