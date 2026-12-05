// 모바일 하단 아일랜드 (TODO 040): 스크롤에 따라 줄이고 펼치는 규칙과 지표명 정리 (순수 함수, 테스트 대상)

/** 맨 위 근처(px)면 항상 펼침 */
export const DOCK_TOP_ZONE = 24;
/** 이만큼(px) 이상 한 방향으로 움직여야 상태를 바꿈 (작은 흔들림 무시) */
export const DOCK_SCROLL_THRESHOLD = 8;
/** 스크롤이 이만큼(ms) 멈추면 다시 펼침 */
export const DOCK_IDLE_EXPAND_MS = 1200;

/**
 * 다음 줄임 상태. delta 는 직전 스크롤 위치와의 차이 (아래로 + / 위로 -).
 * 맨 위 근처면 펼침, 아래로 충분히 내리면 줄임, 위로 충분히 올리면 펼침, 그 밖에는 그대로.
 */
export function nextDockCompact(prev: boolean, scroll: { scrollTop: number; delta: number }): boolean {
  if (scroll.scrollTop < DOCK_TOP_ZONE) return false;
  if (scroll.delta >= DOCK_SCROLL_THRESHOLD) return true;
  if (scroll.delta <= -DOCK_SCROLL_THRESHOLD) return false;
  return prev;
}

/** 메뉴 제목에서 '카테고리 > ' 앞부분을 뺀 지표명 */
export const dockItemTitle = (title: string): string => title.replace(/^[^>]+>\s*/, '');
