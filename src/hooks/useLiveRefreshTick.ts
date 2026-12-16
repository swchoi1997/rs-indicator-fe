import { useEffect, useState } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import { isDomesticLiveHours } from '../utils/intradayPolling';

/**
 * 국내 장중(평일 08:00~20:10)에 탭이 보이는 동안 intervalMs마다 1씩 오르는 값 (TODO 078)
 * - 탭이 숨겨져 있거나 장 밖이면 오르지 않음 (요청 없음)
 * - 숨겨졌다 다시 보이면, 마지막 갱신 뒤 intervalMs가 지났을 때만 바로 1번 오름
 * - enabled=false면 아무것도 하지 않음
 * - isLive: 장중 판정 (기본 국내. 미국 지수는 isUsLiveHours, TODO 096). 모듈 수준 함수처럼 바뀌지 않는 값을 넘길 것
 */
export function useLiveRefreshTick(intervalMs: number, enabled = true, isLive: (now: Dayjs) => boolean = isDomesticLiveHours): number {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let lastAt = Date.now();
    const bump = () => {
      if (document.hidden || !isLive(dayjs())) return;
      lastAt = Date.now();
      setTick((k) => k + 1);
    };
    const timer = window.setInterval(bump, intervalMs);
    const onVisible = () => {
      if (!document.hidden && Date.now() - lastAt >= intervalMs) bump();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [intervalMs, enabled, isLive]);

  return tick;
}
