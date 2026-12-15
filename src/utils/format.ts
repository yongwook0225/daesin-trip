import type { AmbienceId, Currency, TransitMode } from '../data/types';

export function money(amount: number, currency: Currency): string {
  return `${currency.symbol}${amount.toLocaleString('ko-KR')}`;
}

export function krw(amount: number, currency: Currency): string {
  const won = Math.round((amount * currency.krwPerUnit) / 100) * 100;
  return `약 ${won.toLocaleString('ko-KR')}원`;
}

export function duration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

export const MODE_LABEL: Record<TransitMode, string> = {
  walk: '도보',
  train: '전철',
  metro: '지하철',
  bus: '버스',
  taxi: '택시',
  boat: '배',
};

export const MODE_AMBIENCE: Record<TransitMode, AmbienceId> = {
  walk: 'walk',
  train: 'train',
  metro: 'train',
  bus: 'road',
  taxi: 'road',
  boat: 'boat',
};

/** 받침에 맞는 조사 "로/으로"를 붙인다. 받침이 없거나 ㄹ이면 "로"다. */
export function toward(name: string): string {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  const final = code >= 0 && code < 11172 ? code % 28 : 0;
  return `${name}${final === 0 || final === 8 ? '로' : '으로'}`;
}
