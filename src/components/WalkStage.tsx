import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { City } from '../data/destinations';
import { useTripStore } from '../store/useTripStore';
import type { WalkEvents, WalkWorld } from '../three';
import type { StreetMap, StreetPlace } from '../utils/street';
import { ambience, type SkyPhase } from '../utils/timeAndSound';
import { Stage3D, type Three } from './Stage3D';

const NONE: string[] = [];
/** 걷는 법 안내는 한 번 걸어 본 뒤로는 띄우지 않는다. */
let knowsHowToWalk = false;

export interface WalkStageHandle {
  walkTo: (place: StreetPlace) => void;
  cheer: () => void;
}

interface Props {
  ref?: Ref<WalkStageHandle>;
  street: StreetMap;
  city: City;
  sky: SkyPhase;
  seed: number;
  doneIds?: string[];
  label: string;
  onNear?: WalkEvents['onNear'];
  /** 가까이 있는 장소에서 Enter를 누르거나 장소를 눌렀을 때 */
  onInteract?: WalkEvents['onInteract'];
  /** 길을 얼마나 걸었는지(0~1) */
  onProgress?: WalkEvents['onProgress'];
  onEnd?: WalkEvents['onEnd'];
  onFirstMove?: WalkEvents['onFirstMove'];
  onWalk?: WalkEvents['onWalk'];
}

/** 여행자를 직접 걷게 하는 3D 무대 */
export function WalkStage(props: Props) {
  const { ref, street, city, sky, seed, doneIds = NONE, label } = props;
  const world = useRef<WalkWorld | null>(null);
  const failed = useRef(false);
  const latest = useRef(props);
  latest.current = props;
  const done = useRef(doneIds);
  done.current = doneIds;
  const [hint, setHint] = useState(() => !knowsHowToWalk && !useTripStore.getState().trip?.pos);

  const create = useCallback(
    (three: Three) =>
      three.createWalk({
        map: street,
        city,
        sky,
        seed,
        // 하늘을 바꿔 장면을 다시 세워도 서 있던 자리에서 이어진다.
        start: useTripStore.getState().trip?.pos ?? null,
        doneIds: done.current,
        events: () => ({
          onNear: latest.current.onNear,
          onInteract: latest.current.onInteract,
          onProgress: latest.current.onProgress,
          onEnd: latest.current.onEnd,
          onWalk: latest.current.onWalk,
          onRest: (p) => useTripStore.getState().savePosition(p),
          onStep: () => ambience.sfx('step'),
          onFirstMove: () => {
            knowsHowToWalk = true;
            setHint(false);
            latest.current.onFirstMove?.();
          },
        }),
      }),
    [street, city, sky, seed],
  );

  useEffect(() => world.current?.setDone(doneIds), [doneIds]);

  useImperativeHandle(
    ref,
    () => ({
      walkTo: (place) => {
        if (failed.current) latest.current.onNear?.(place);
        else world.current?.walkTo(place.id);
      },
      cheer: () => world.current?.cheer(),
    }),
    [],
  );

  return (
    <Stage3D
      create={create}
      onReady={(w) => void (world.current = w)}
      onFail={() => {
        failed.current = true;
        setHint(false);
      }}
      label={`${label}. W A S D나 화살표로 걷고 Enter로 들어갑니다.`}
      loading="거리를 세우는 중입니다"
      className="size-full"
    >
      {hint && (
        <div className="anim-rise pointer-events-none absolute inset-x-0 bottom-24 mx-auto w-max max-w-[86%] rounded-xl bg-ink/90 px-5 py-3.5 text-center font-semibold text-white">
          <p className="pointer-coarse:hidden">
            <Key>W</Key> <Key>A</Key> <Key>S</Key> <Key>D</Key> 또는 화살표로 걷기, <Key>Shift</Key> 달리기
            <span className="mt-1.5 block text-sm font-normal text-white/80">마우스로 끌면 둘러보고, 바닥이나 가게를 누르면 그리로 걸어갑니다</span>
          </p>
          <p className="hidden pointer-coarse:block">
            화면 왼쪽을 밀어 걷고, 오른쪽을 끌어 둘러보세요
            <span className="mt-1.5 block text-sm font-normal text-white/80">가고 싶은 곳을 톡 눌러도 걸어갑니다</span>
          </p>
        </div>
      )}
    </Stage3D>
  );
}

const Key = ({ children }: { children: string }) => <kbd className="dial rounded-md bg-white/15 px-1.5 py-0.5 text-sm">{children}</kbd>;
