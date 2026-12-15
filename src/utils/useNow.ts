import { useEffect, useState } from 'react';

/** 주기적으로 갱신되는 현재 시각. 진행률은 모두 이 값과 저장된 기준 시각의 차이로 계산한다. */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
