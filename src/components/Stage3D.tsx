import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { World } from '../three';

export type Three = typeof import('../three');

interface Props<W extends World> {
  /** 장면을 만드는 함수. 이 함수가 바뀌면 장면을 새로 세운다. */
  create: (three: Three) => W;
  onReady?: (world: W | null) => void;
  /** 이 브라우저에서 3D를 쓸 수 없을 때 */
  onFail?: () => void;
  label: string;
  loading?: string;
  className?: string;
  children?: ReactNode;
}

/** 3D 장면을 띄우는 자리. three.js는 처음 필요할 때 불러온다. */
export function Stage3D<W extends World>({ create, onReady, onFail, label, loading = '풍경을 세우는 중입니다', className = '', children }: Props<W>) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const latest = useRef({ onReady, onFail });
  latest.current = { onReady, onFail };

  // 화면을 떠나는 즉시 장면을 멈춰야 하므로 layout effect를 쓴다.
  useLayoutEffect(() => {
    let cancelled = false;
    let stop: (() => void) | false = false;
    setState('loading');
    const fail = () => {
      if (cancelled) return;
      setState('failed');
      latest.current.onFail?.();
    };
    import('../three').then((three) => {
      // 안내 문구가 먼저 그려지도록 한 박자 쉬고 장면을 만든다.
      window.setTimeout(() => {
        if (cancelled || !box.current) return;
        const world = create(three);
        stop = three.mount(box.current, world);
        if (!stop) return fail();
        setState('ready');
        latest.current.onReady?.(world);
      }, 30);
    }, fail);
    return () => {
      cancelled = true;
      if (stop) stop();
      latest.current.onReady?.(null);
    };
  }, [create]);

  return (
    <div
      ref={box}
      role="group"
      aria-label={label}
      className={`relative overflow-hidden select-none ${className}`}
      style={{ background: 'linear-gradient(var(--sky-1), var(--sky-2) 55%, var(--sky-3))' }}
    >
      {state !== 'ready' && (
        <p className="pointer-events-none absolute inset-0 grid place-items-center px-6 text-center font-semibold text-on-sky" role="status">
          {state === 'loading' ? loading : '이 브라우저에서는 3D 풍경을 그릴 수 없습니다. 여행은 안내판의 버튼으로 계속할 수 있습니다.'}
        </p>
      )}
      {children}
    </div>
  );
}
