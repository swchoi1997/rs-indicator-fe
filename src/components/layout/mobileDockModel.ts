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

// ---------- 아래 아일랜드 버튼 (TODO 060): 메뉴 편집 순서를 따름 ----------
export type DockIconKey = 'INVESTOR' | 'MACRO' | 'MARKET' | 'STOCK' | 'CUSTOM' | 'OTHER';

export interface DockTab {
  id: string; // 카테고리 코드 (국내·미국 종목은 STOCK 하나)
  label: string;
  iconKey: DockIconKey;
  target: { categoryCode: string; itemCode: string; symbol: string };
}

const DOCK_LABELS: Record<string, string> = { INVESTOR: '수급', MACRO: '거시', MARKET: '지수', STOCK: '종목', CUSTOM: '사용자' };
// 아래 버튼에 넣지 않는 분류 (재미는 사이드바에서만, TODO 060)
const DOCK_EXCLUDED = new Set(['FUN']);
/** 375px 화면(좌우 여백 12px)에 48px 버튼이 들어가는 개수 (홈·요약 포함). 넘으면 44px로 좁히고, 그래도 넘치면 바 안에서 옆으로 밂 */
export const DOCK_ROOMY_COUNT = 6;

/** 국내·미국 관심 종목은 '종목' 버튼 하나로 */
const dockCategory = (code: string) => (code === 'STOCK_US' ? 'STOCK' : code);

/**
 * 메뉴 순서(사이드바와 같은 평평한 목록)에서 분류별 버튼을 처음 나온 순서대로 만든다.
 * 버튼은 그 분류의 첫 항목으로 이동. 이름을 모르는 분류는 카테고리 이름 앞 2글자
 */
export function buildDockTabs(menuOrder: { categoryCode: string; itemCode: string; symbol?: string; title: string }[]): DockTab[] {
  const tabs: DockTab[] = [];
  const seen = new Set<string>();
  for (const item of menuOrder) {
    const id = dockCategory(item.categoryCode);
    if (seen.has(id) || DOCK_EXCLUDED.has(id) || id === 'HOME') continue;
    seen.add(id);
    const categoryName = item.title.split('>')[0].trim();
    tabs.push({
      id,
      label: DOCK_LABELS[id] ?? (categoryName.slice(0, 2) || id),
      iconKey: (id in DOCK_LABELS ? id : 'OTHER') as DockIconKey,
      target: { categoryCode: item.categoryCode, itemCode: item.itemCode, symbol: item.symbol || item.itemCode },
    });
  }
  return tabs;
}
