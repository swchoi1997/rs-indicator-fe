import type { Dayjs } from 'dayjs';

// 장중 수급 자동 갱신 주기 (배치는 5분 간격, 화면은 1분마다 확인)
export const LIVE_POLL_INTERVAL_MS = 60_000;

// 평일 08:00~20:10 (20:00 마지막 수집 반영 여유 10분). 국내 장중 배치가 도는 시간대
export const isDomesticLiveHours = (now: Dayjs): boolean => {
  const day = now.day();
  if (day === 0 || day === 6) return false;
  const minutes = now.hour() * 60 + now.minute();
  return minutes >= 8 * 60 && minutes <= 20 * 60 + 10;
};

// 평일 08:00~20:10 사이에 오늘(dt) 데이터를 보고 있을 때만 자동 갱신
export const isLivePollingWindow = (now: Dayjs, dt: string | undefined): boolean => {
  if (!dt || dt !== now.format('YYYYMMDD')) return false;
  return isDomesticLiveHours(now);
};
