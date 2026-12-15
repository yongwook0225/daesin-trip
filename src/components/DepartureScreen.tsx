import { useState } from 'react';
import { getCity, getOrigin } from '../data/destinations';
import { useTripStore, type Trip } from '../store/useTripStore';
import { BoardingPass } from './Docs';
import { SpeedPicker } from './SpeedPicker';

const SEATS = [
  { id: '14A', label: '왼쪽 창가', desc: '날개 앞, 구름이 잘 보이는 자리' },
  { id: '14C', label: '통로', desc: '화장실에 갈 때 아무도 깨우지 않는 자리' },
  { id: '31F', label: '맨 뒤 창가', desc: '옆자리가 비어 있을지도 모르는 자리' },
];

export function DepartureScreen({ trip }: { trip: Trip }) {
  const city = getCity(trip.cityId);
  const origin = getOrigin(trip.originCode);
  const { chooseSeat, board, reset } = useTripStore.getState();
  const [tearing, setTearing] = useState(false);

  const tearAndBoard = () => {
    setTearing(true);
    window.setTimeout(board, 520);
  };

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-3xl font-extrabold tracking-tight text-on-sky sm:text-5xl">{origin.name}, 게이트 {trip.flight.gate}</h1>
      <p className="mt-3 text-lg text-on-sky">좌석을 고르면 바로 탑승할 수 있습니다. 짐은 부치지 않아도 됩니다.</p>

      <div className={`anim-rise mt-7 drop-shadow-xl transition-all duration-500 ${tearing ? '-translate-y-6 rotate-1 opacity-0' : ''}`}>
        <BoardingPass
          city={city}
          originCode={trip.originCode}
          flightNo={trip.flight.flightNo}
          gate={trip.flight.gate}
          minutes={trip.flight.minutes}
          seat={trip.seat}
          at={trip.startedAt}
        />
      </div>

      <div className="panel mt-6 space-y-6 p-5 sm:p-6">
        <fieldset>
          <legend className="mb-3 text-lg font-bold">좌석</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {SEATS.map((s) => {
              const on = trip.seat === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => chooseSeat(s.id)}
                  className={`rounded-xl border-2 p-3.5 text-left ${on ? 'border-signal bg-signal text-ink' : 'border-line hover:bg-panel-2'}`}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-bold">{s.label}</span>
                    <span className="dial font-bold">{s.id}</span>
                  </span>
                  <span className={`mt-1 block text-sm ${on ? 'text-ink/80' : 'text-muted'}`}>{s.desc}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
        <div>
          <p className="mb-3 text-lg font-bold">비행 속도</p>
          <SpeedPicker />
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={!trip.seat || tearing} onClick={tearAndBoard} className="btn btn-primary flex-1 text-lg">
            {trip.seat ? '탑승하기' : '좌석을 먼저 골라 주세요'}
          </button>
          <button type="button" onClick={reset} className="btn btn-ghost">
            발권 취소
          </button>
        </div>
      </div>
    </div>
  );
}
