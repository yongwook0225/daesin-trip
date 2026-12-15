import { useId } from 'react';
import { AIRLINE, getCity, getOrigin, type City, type Stamp } from '../data/destinations';
import type { Trip, TripDoc } from '../store/useTripStore';
import { money } from '../utils/format';
import { formatClock, formatDate } from '../utils/timeAndSound';

/** 문자열에서 정해진 무늬를 뽑아 같은 문서는 항상 같은 바코드를 갖게 한다. */
function hash(text: string): number {
  let h = 7;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

export function Barcode({ value, className = 'h-9 w-full' }: { value: string; className?: string }) {
  let h = hash(value) || 1;
  let x = 0;
  const bars = [];
  while (x < 160) {
    h = (h * 48271) % 2147483647;
    const w = 1 + (h % 4);
    bars.push(<rect key={x} x={x} width={w} height={30} />);
    x += w + 1 + ((h >> 5) % 3);
  }
  return (
    <svg viewBox="0 0 160 30" preserveAspectRatio="none" className={className} fill="currentColor" aria-hidden="true">
      {bars}
    </svg>
  );
}

/* ---------- 탑승권 ---------- */

interface BoardingPassProps {
  city: City;
  originCode: string;
  flightNo: string;
  gate: string;
  minutes: number;
  seat: string | null;
  at: number;
}

export function BoardingPass({ city, originCode, flightNo, gate, minutes, seat, at }: BoardingPassProps) {
  const origin = getOrigin(originCode);
  const arrival = at + minutes * 60_000;
  const cells = [
    ['편명', flightNo],
    ['게이트', gate],
    ['좌석', seat ?? '--'],
    ['탑승일', formatDate(at, 9).slice(5)],
  ];
  return (
    <div className="pass-notch grid overflow-hidden rounded-xl bg-paper text-paper-text [--notch:-20px] sm:grid-cols-[1fr_11rem] sm:[--notch:calc(100%-11rem)]">
      <div>
        <div className="flex items-center justify-between gap-3 px-5 py-2.5 text-white" style={{ background: city.ink }}>
          <span className="font-extrabold tracking-wide">{AIRLINE.name}</span>
          <span className="text-sm font-semibold">탑승권</span>
        </div>
        <div className="px-5 pt-4 pb-5">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="dial text-4xl leading-none font-bold sm:text-5xl">{origin.code}</p>
              <p className="mt-1.5 text-sm text-paper-muted">
                {origin.city} <span className="dial">{formatClock(at, 9)}</span>
              </p>
            </div>
            <div className="mb-7 flex flex-1 items-center" aria-hidden="true">
              <span className="size-2 rounded-full border-2 border-paper-text" />
              <span className="h-0 flex-1 border-t-2 border-dashed border-paper-line" />
              <span className="size-2 rounded-full bg-paper-text" />
            </div>
            <div className="min-w-0 text-right">
              <p className="dial text-4xl leading-none font-bold sm:text-5xl">{city.airport.code}</p>
              <p className="mt-1.5 text-sm text-paper-muted">
                {city.name} <span className="dial">{formatClock(arrival, city.utcOffset)}</span>
              </p>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-4 gap-2 border-t border-paper-line pt-3">
            {cells.map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-paper-muted">{k}</dt>
                <dd className="dial text-base font-bold whitespace-nowrap sm:text-lg">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <div className="perforation flex justify-between gap-5 px-5 py-4 max-sm:items-center sm:flex-col sm:gap-3 sm:px-4 max-sm:border-t-2 max-sm:border-l-0 max-sm:border-dashed max-sm:border-paper-line">
        <div>
          <p className="text-xs text-paper-muted">탑승객</p>
          <p className="font-bold">나를 대신하는 나</p>
          <p className="mt-2 text-xs text-paper-muted max-sm:hidden">좌석</p>
          <p className="dial text-2xl font-bold max-sm:hidden">{seat ?? '--'}</p>
        </div>
        <Barcode value={`${flightNo}${at}`} className="h-9 w-full max-sm:max-w-36" />
      </div>
    </div>
  );
}

/* ---------- 영수증·승차권 ---------- */

export function Receipt({ doc, city }: { doc: TripDoc; city: City }) {
  const isExchange = doc.kind === 'exchange';
  return (
    <div className="receipt text-sm">
      <p className="text-center text-base font-bold">{doc.title}</p>
      {doc.sub && <p className="text-center text-xs text-paper-muted">{doc.sub}</p>}
      <p className="mt-2 text-center text-xs text-paper-muted">
        {formatDate(doc.at, city.utcOffset)} {formatClock(doc.at, city.utcOffset)} (현지)
      </p>
      <ul className="my-3 space-y-1 border-y border-dashed border-paper-text/40 py-2.5">
        {doc.items.map((item) => (
          <li key={item.name} className="flex justify-between gap-3">
            <span>{item.name}</span>
            <span className="whitespace-nowrap">{money(item.price, city.currency)}</span>
          </li>
        ))}
      </ul>
      <p className="flex justify-between text-base font-bold">
        <span>{isExchange ? '받은 금액' : '합계'}</span>
        <span>{money(doc.total, city.currency)}</span>
      </p>
      <Barcode value={doc.id} className="mt-3 h-7 w-full" />
      <p className="mt-2 text-center text-xs text-paper-muted">가상 영수증 · 실제 결제 아님</p>
    </div>
  );
}

export function Ticket({ doc, city }: { doc: TripDoc; city: City }) {
  return (
    <div className="overflow-hidden rounded-lg bg-paper text-paper-text">
      <div className="h-2" style={{ background: city.ink }} />
      <div className="px-4 py-3">
        <p className="flex justify-between gap-2 text-sm">
          <span className="font-bold">{doc.title}</span>
          <span className="dial text-xs text-paper-muted">{formatClock(doc.at, city.utcOffset)}</span>
        </p>
        <p className="mt-2 text-lg leading-snug font-extrabold">
          {doc.from} <span className="text-paper-muted">→</span> {doc.to}
        </p>
        <p className="mt-1 text-sm text-paper-muted">{doc.total > 0 ? money(doc.total, city.currency) : doc.sub}</p>
      </div>
    </div>
  );
}

export function DocCard({ doc, trip }: { doc: TripDoc; trip: Trip }) {
  const city = getCity(trip.cityId);
  if (doc.kind === 'boarding') {
    return (
      <div className="overflow-hidden rounded-lg bg-paper text-paper-text">
        <p className="flex justify-between px-4 py-2 text-sm font-bold text-white" style={{ background: city.ink }}>
          <span>{AIRLINE.name}</span>
          <span className="dial">{doc.title}</span>
        </p>
        <div className="px-4 py-3">
          <p className="dial text-3xl font-bold">
            {doc.from}
            <span className="mx-1 text-paper-muted">→</span>
            {doc.to}
          </p>
          <p className="mt-1 text-sm text-paper-muted">{doc.sub}</p>
          <Barcode value={doc.id} className="mt-3 h-7 w-full" />
        </div>
      </div>
    );
  }
  return doc.kind === 'ticket' ? <Ticket doc={doc} city={city} /> : <Receipt doc={doc} city={city} />;
}

/* ---------- 도장 ---------- */

interface StampMarkProps {
  stamp: Stamp;
  ink: string;
  date?: string;
  bonus?: boolean;
  animate?: boolean;
  className?: string;
}

/** 잉크가 고르게 묻지 않은 고무도장. 같은 도장은 항상 같은 각도로 찍힌다. */
export function StampMark({ stamp, ink, date, bonus = false, animate = false, className = 'size-28' }: StampMarkProps) {
  const id = useId();
  const tilt = (hash(stamp.id) % 22) - 11;
  const glyphSize = [...stamp.glyph].length > 3 ? 23 : [...stamp.glyph].length > 2 ? 27 : 33;
  return (
    <svg
      viewBox="0 0 120 120"
      className={`${className} ${animate ? 'anim-stamp' : ''}`}
      style={{ '--tilt': `${tilt}deg`, transform: `rotate(${tilt}deg)`, color: ink } as React.CSSProperties}
      role="img"
      aria-label={`${stamp.label} 스탬프${date ? `, ${date}` : ''}`}
    >
      <defs>
        <filter id={`${id}-ink`} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves={2} seed={hash(stamp.id) % 90} />
          <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -5 3.8" />
          <feComposite in="SourceGraphic" operator="in" />
        </filter>
        <path id={`${id}-arc`} d="M18 60a42 42 0 0 1 84 0" />
      </defs>
      <g filter={`url(#${id}-ink)`} fill="currentColor" stroke="currentColor">
        {bonus ? (
          <g fill="none">
            <path d="M60 5 108 32v56L60 115 12 88V32z" strokeWidth={4} strokeLinejoin="round" />
            <path d="M60 14 100 37v46L60 106 20 83V37z" strokeWidth={1.500} strokeLinejoin="round" />
          </g>
        ) : (
          <g fill="none">
            <circle cx={60} cy={60} r={55} strokeWidth={4} />
            <circle cx={60} cy={60} r={35} strokeWidth={1.500} />
          </g>
        )}
        {bonus ? (
          <text x={60} y={81} fontSize={Math.min(11.5, 80 / [...stamp.label].length)} fontWeight={700} textAnchor="middle" stroke="none">
            {stamp.label}
          </text>
        ) : (
          <text fontSize={12} fontWeight={800} stroke="none" textAnchor="middle">
            <textPath href={`#${id}-arc`} startOffset="50%">
              {stamp.label}
            </textPath>
          </text>
        )}
        <text x={60} y={bonus ? 49 : 61} fontSize={glyphSize} fontWeight={800} textAnchor="middle" dominantBaseline="central" stroke="none">
          {stamp.glyph}
        </text>
        {date && !bonus && (
          <text x={60} y={107} fontSize={9.500} fontWeight={700} textAnchor="middle" stroke="none" fontFamily="var(--font-dial)">
            {date}
          </text>
        )}
      </g>
    </svg>
  );
}
