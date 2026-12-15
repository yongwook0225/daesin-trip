import { useState, type ReactNode } from 'react';
import type { City } from '../data/destinations';

/** 3D 화면 위에 정보를 얹는 틀. 빈 곳은 손가락과 마우스가 장면까지 통과한다. */
export function Hud({ children }: { children: ReactNode }) {
  return <div className="pointer-events-none absolute inset-0 z-10 flex flex-col gap-3 p-3 sm:p-5">{children}</div>;
}

/** 위쪽 줄: 왼쪽은 안내판, 오른쪽은 단추들 */
export function HudTop({ children }: { children: ReactNode }) {
  return <div className="flex items-start justify-between gap-3 max-sm:flex-col-reverse max-sm:items-stretch">{children}</div>;
}

interface NamePlateProps {
  title: string;
  sub?: string;
  tag: ReactNode;
  city: City;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** 왼쪽 위의 지명 안내판. 걷기 시작하면 접힌다. */
export function NamePlate({ title, sub, tag, city, open, onToggle, children }: NamePlateProps) {
  return (
    <section className="pointer-events-auto w-full max-w-[25rem] min-w-0 overflow-hidden rounded-2xl shadow-xl max-sm:max-w-none short:max-w-[15rem]">
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-stretch bg-paper text-left text-paper-text">
        <span className="min-w-0 flex-1 px-4 py-2.5">
          <span className="block text-xl leading-tight font-extrabold tracking-tight sm:text-2xl">{title}</span>
          {sub && <span className="block truncate text-sm text-paper-muted">{sub}</span>}
        </span>
        <span className="flex max-w-[45%] items-center gap-1.5 px-3 text-sm font-semibold text-white" style={{ background: city.ink }}>
          {tag}
        </span>
      </button>
      {open && <div className="anim-rise max-h-[46dvh] overflow-y-auto bg-panel text-fg max-sm:max-h-[32dvh]">{children}</div>}
    </section>
  );
}

export interface HudMenuItem {
  id: string;
  label: string;
  content: ReactNode;
  /** 눈에 띄게 할지 */
  hot?: boolean;
  wide?: boolean;
}

/** 오른쪽 위의 단추들. 누르면 아래로 펼쳐진다. */
export function HudMenu({ items }: { items: HudMenuItem[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = items.find((i) => i.id === openId);
  return (
    <div className="pointer-events-auto relative shrink-0 self-end sm:self-start" onKeyDown={(e) => e.key === 'Escape' && setOpenId(null)}>
      <div className="flex justify-end gap-2">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-expanded={openId === item.id}
            onClick={() => setOpenId(openId === item.id ? null : item.id)}
            className={`min-h-11 rounded-xl px-3.5 font-bold shadow-lg ${openId === item.id ? 'bg-white text-ink' : item.hot ? 'bg-signal text-ink' : 'bg-ink/90 text-white hover:bg-ink'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {open && (
        <div
          className={`anim-rise absolute top-full right-0 z-20 mt-2 max-h-[62dvh] overflow-auto rounded-2xl shadow-2xl ${open.wide ? 'w-[min(46rem,calc(100vw-1.5rem))]' : 'w-[min(23rem,calc(100vw-1.5rem))]'}`}
        >
          {open.content}
        </div>
      )}
    </div>
  );
}
