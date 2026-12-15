import { describe, expect, it } from 'vitest';
import { CITIES, exitsOf } from '../data/destinations';
import { SOUNDSCAPES, legSound, spotSound, type SoundKit } from './soundscapes';

/** 소리를 내는 대신 어떤 악기를 어떻게 썼는지 적어 둔다. */
function record(id: string, night: boolean) {
  const calls: [string, ...unknown[]][] = [];
  const kit = new Proxy({} as SoundKit, {
    get: (_, name: string) => (...args: unknown[]) => {
      calls.push([name, ...args.filter((a) => typeof a !== 'function')]);
      const fn = args.find((a) => typeof a === 'function') as ((at: number) => void) | undefined;
      fn?.(0);
    },
  });
  SOUNDSCAPES[id].play(kit, night);
  return calls;
}

const spots = CITIES.flatMap((c) => c.spots);

describe('장소별 소리', () => {
  it('모든 장소가 자기만의 소리와 이름을 갖는다', () => {
    const ids = spots.map(spotSound);
    expect(ids).toEqual(spots.map((s) => s.id));
    expect(new Set(ids.map((id) => SOUNDSCAPES[id].label)).size).toBe(spots.length);
  });

  it('밤에도 장소마다 짜임새가 다르다', () => {
    for (const night of [false, true]) {
      // 무작위 높이와 길이는 빼고, 반복 간격과 깔리는 소리만 비교한다.
      const shapes = spots.map((s) => JSON.stringify(record(s.id, night).filter(([name]) => ['bed', 'every', 'loop', 'echo', 'drone'].includes(name))));
      expect(new Set(shapes).size).toBe(spots.length);
    }
  });

  it('모든 이동 구간의 소리가 있다', () => {
    for (const city of CITIES) for (const spot of city.spots) for (const { leg } of exitsOf(spot)) expect(SOUNDSCAPES[legSound(leg, city)], `${spot.id}→${leg.to}`).toBeDefined();
  });

  it('소리 크기와 높이는 Web Audio가 받아들이는 양수다', () => {
    for (const id of Object.keys(SOUNDSCAPES)) {
      for (const night of [false, true]) {
        for (const [name, ...args] of record(id, night)) {
          if (name === 'tone' || name === 'voice') for (const n of [args[0], args[2], args[3]] as number[]) expect(n, `${id} ${name}`).toBeGreaterThan(0);
          if (name === 'hit' || name === 'swell') for (const n of [args[1], args[3], args[4]] as number[]) expect(n, `${id} ${name}`).toBeGreaterThan(0);
        }
      }
    }
  });
});