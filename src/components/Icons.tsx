import type { ReactNode } from 'react';
import type { TransitMode } from '../data/types';

interface IconProps {
  className?: string;
}

function Svg({ className = 'size-5', children }: IconProps & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const PlaneIcon = ({ className = 'size-5' }: IconProps) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M22 12c0-1-.9-1.700-2-1.700h-5L9.500 2H7.300l2.700 8.300H5.300L3.400 8H1.800L3 12l-1.200 4h1.600l1.900-2.300H10L7.300 22h2.200l5.500-8.300h5c1.100 0 2-.7 2-1.700z" />
  </svg>
);

export const PassportIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x={5} y={2.500} width={14} height={19} rx={2} />
    <circle cx={12} cy={10} r={3.500} />
    <path d="M9 17.500h6" />
  </Svg>
);

export const SoundIcon = ({ on, ...p }: IconProps & { on: boolean }) => (
  <Svg {...p}>
    <path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" />
    {on ? <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.500a8 8 0 0 1 0 11" /> : <path d="m16 9.500 5 5m0-5-5 5" />}
  </Svg>
);

export const CloseIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

export const BackIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20 12H5M11 6l-6 6 6 6" />
  </Svg>
);

export const ArrowIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 12h15M13 6l6 6-6 6" />
  </Svg>
);

export function ModeIcon({ mode, className }: IconProps & { mode: TransitMode }) {
  switch (mode) {
    case 'walk':
      return (
        <Svg className={className}>
          <circle cx={13} cy={4} r={1.800} />
          <path d="M9 21l2.500-6L9 12.500l1-5 3 .5 2 3 3 1M14 21l-1-5-1.500-1.500M10 7.500 7 10v3" />
        </Svg>
      );
    case 'train':
    case 'metro':
      return (
        <Svg className={className}>
          <rect x={5} y={3} width={14} height={14} rx={3} />
          <path d="M5 11h14M12 3v8M8 21l2-4M16 21l-2-4" />
          <path d="M8.500 14h.01M15.500 14h.01" />
        </Svg>
      );
    case 'boat':
      return (
        <Svg className={className}>
          <path d="M3 14h18l-3 5H6zM6 14V8h9l3 6M9 8V4M2 21.500c2 0 2-1 4-1s2 1 4 1 2-1 4-1 2 1 4 1 2-1 4-1" />
        </Svg>
      );
    case 'bus':
    case 'taxi':
      return (
        <Svg className={className}>
          <path d="M3 16v-4l2.500-5h13L21 12v4zM5 12h14M9.500 7V4.500h5V7" />
          <circle cx={7} cy={17} r={2} />
          <circle cx={17} cy={17} r={2} />
        </Svg>
      );
  }
}
