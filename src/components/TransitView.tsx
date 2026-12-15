import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getSpot, type City, type Leg } from '../data/destinations';
import { useTripStore, type Transit, type Trip } from '../store/useTripStore';
import { MODE_LABEL, duration, toward } from '../utils/format';
import { walkStreet, type StreetPlace } from '../utils/street';
import type { SkyPhase } from '../utils/timeAndSound';
import { useNow } from '../utils/useNow';
import { Hud, HudTop, NamePlate } from './Hud';
import { ModeIcon } from './Icons';
import { Stage3D, type Three } from './Stage3D';
import { WalkStage } from './WalkStage';

interface Props {
  trip: Trip;
  transit: Transit;
  city: City;
  sky: SkyPhase;
  menu: ReactNode;
}

/** 도보는 직접 걷고, 탈것은 실제 경유지를 차례로 지난다. */
export function TransitView(props: Props) {
  return props.transit.leg.mode === 'walk' ? <WalkTransit {...props} /> : <RideTransit {...props} />;
}

/** 길을 고를 때의 결과 글(예: 열차표를 산 이야기) */
function exitStory(trip: Trip, city: City, transit: Transit): string | null {
  const last = trip.log.at(-1)!;
  const choice = getSpot(city, transit.fromId).choices.find((c) => c.id === last.choiceIds.at(-1));
  return choice?.next ? choice.result : null;
}

function WalkTransit({ trip, transit, city, sky, menu }: Props) {
  const arrive = useTripStore((s) => s.arrive);
  const { leg } = transit;
  const from = getSpot(city, transit.fromId);
  const target = getSpot(city, leg.to);
  const street = useMemo(() => walkStreet(leg, from, target), [leg, from, target]);
  const [near, setNear] = useState<StreetPlace | null>(null);
  const [ratio, setRatio] = useState(0);
  const [open, setOpen] = useState(trip.pos === null);

  return (
    <>
      <WalkStage
        street={street}
        city={city}
        sky={sky}
        seed={city.spots.indexOf(target) + 11}
        label={`${toward(target.name)} 걸어가는 길`}
        onNear={setNear}
        // 매 프레임 불리므로 2% 단위로만 다시 그린다.
        onProgress={(r) => setRatio(Math.round(r * 50) / 50)}
        onEnd={arrive}
        onFirstMove={() => setOpen(false)}
      />
      <TransitHud
        leg={leg}
        city={city}
        name={target.name}
        story={exitStory(trip, city, transit)}
        progress={ratio}
        here={near?.label ?? null}
        open={open}
        onToggle={() => setOpen(!open)}
        onSkip={arrive}
        menu={menu}
      >
        길 끝까지 걸어가면 도착합니다.
      </TransitHud>
    </>
  );
}

function RideTransit({ trip, transit, city, sky, menu }: Props) {
  const now = useNow(100);
  const arrive = useTripStore((s) => s.arrive);
  const [open, setOpen] = useState(true);
  const { leg, startedAt, durationMs } = transit;
  const target = getSpot(city, leg.to);
  const progress = Math.min(1, Math.max(0, (now - startedAt) / durationMs));
  const stops = [leg.from, ...(leg.via ?? []), leg.toStop];

  useEffect(() => {
    if (progress >= 1) arrive();
  }, [progress, arrive]);

  const create = useCallback(
    (three: Three) => three.createRide({ leg, startedAt, durationMs, city, sky, target, seed: city.spots.indexOf(target) + 1 }),
    [leg, startedAt, durationMs, city, sky, target],
  );

  return (
    <>
      <Stage3D create={create} label={`${leg.from}에서 ${leg.toStop}까지 가는 풍경`} loading="곧 출발합니다" className="size-full" />
      <TransitHud
        leg={leg}
        city={city}
        name={target.name}
        story={exitStory(trip, city, transit)}
        progress={progress}
        here={stops[Math.round(progress * (stops.length - 1))]}
        open={open}
        onToggle={() => setOpen(!open)}
        onSkip={arrive}
        menu={menu}
      />
    </>
  );
}

interface TransitHudProps {
  leg: Leg;
  city: City;
  name: string;
  story: string | null;
  progress: number;
  here: string | null;
  open: boolean;
  onToggle: () => void;
  onSkip: () => void;
  menu: ReactNode;
  children?: ReactNode;
}

function TransitHud({ leg, city, name, story, progress, here, open, onToggle, onSkip, menu, children }: TransitHudProps) {
  const via = leg.via ?? [];
  return (
    <Hud>
      <HudTop>
        <NamePlate
          title={`${toward(name)} 가는 중`}
          sub={leg.mode === 'walk' ? MODE_LABEL.walk : leg.line}
          tag={<ModeIcon mode={leg.mode} className="size-6" />}
          city={city}
          open={open}
          onToggle={onToggle}
        >
          <div className="space-y-2 p-4 leading-relaxed sm:p-5">
            {story && <p className="font-semibold">{story}</p>}
            <p>
              {leg.note} {children}
            </p>
          </div>
        </NamePlate>
        {menu}
      </HudTop>

      <div className="panel pointer-events-auto mx-auto mt-auto w-full max-w-4xl p-4 shadow-2xl sm:px-6">
        <div className="flex items-center gap-3 text-sm font-bold sm:text-base">
          <span className="max-w-[30%]">{leg.from}</span>
          <div
            role="progressbar"
            aria-label="이동 진행률"
            aria-valuenow={Math.round(progress * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="relative h-2 flex-1 rounded-full bg-line"
          >
            <div className="h-full rounded-full transition-[width] duration-100 ease-linear" style={{ width: `${progress * 100}%`, background: city.ink }} />
            {via.map((v, i) => (
              <span
                key={v}
                className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-panel"
                style={{ left: `${((i + 1) / (via.length + 1)) * 100}%`, borderColor: city.ink }}
              />
            ))}
            <span
              className="absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-panel bg-signal transition-[left] duration-100 ease-linear"
              style={{ left: `${progress * 100}%` }}
            />
          </div>
          <span className="max-w-[30%]">{leg.toStop}</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <p>
            {here && <strong className="mr-2">{here}</strong>}
            실제 {duration(leg.minutes)} 거리, 남은 시간 <span className="dial font-bold">{duration(Math.ceil(leg.minutes * (1 - progress)))}</span>
          </p>
          <button type="button" onClick={onSkip} className="btn btn-ghost max-sm:w-full">
            바로 도착하기
          </button>
        </div>
      </div>
    </Hud>
  );
}
