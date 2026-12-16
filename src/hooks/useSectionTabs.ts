import { useCallback, useEffect } from 'react';
import { TEMPLE_NAV, indicatorTabTarget, parseSavedScreen, sectionOf, type Section } from '../components/layout/sectionModel';
import { useMenuItemActive } from './useMenuItemActive';

const LAST_SCREEN_KEY = 'lastIndicatorScreen';

/**
 * 맨 위 두 탭 (TODO 113): 지금 탭과 탭 이동. 마지막으로 본 지표 화면을 저장해 두고 기도원에서 돌아올 때 씀
 * (저장소에 두어 기도원에서 새로고침해도 돌아갈 곳이 남음)
 */
export function useSectionTabs(
  category: string,
  item: string,
  symbol: string,
  navigateTo: (category: string, item: string, symbol?: string) => void
) {
  const section = sectionOf(category, item);
  // 주소로 바로 들어온 기도원에서는 메뉴를 받기 전에도 지금 탭이 보이게
  const showTemple = useMenuItemActive(TEMPLE_NAV.category, TEMPLE_NAV.item) || section === 'TEMPLE';

  useEffect(() => {
    if (section !== 'INDICATOR') return;
    try {
      localStorage.setItem(LAST_SCREEN_KEY, JSON.stringify({ category, item, symbol }));
    } catch {
      // 저장소를 못 쓰면 홈으로 돌아감
    }
  }, [section, category, item, symbol]);

  const selectSection = useCallback(
    (next: Section) => {
      if (next === 'TEMPLE' && section === 'TEMPLE') return;
      let saved = null;
      try {
        saved = parseSavedScreen(localStorage.getItem(LAST_SCREEN_KEY));
      } catch {
        // 저장소를 못 쓰면 홈으로 돌아감
      }
      const nav = next === 'TEMPLE' ? TEMPLE_NAV : indicatorTabTarget(section, saved);
      navigateTo(nav.category, nav.item, nav.symbol);
      // 긴 화면 중간에서 옮겨도 새 탭은 맨 위부터
      window.scrollTo({ top: 0 });
    },
    [section, navigateTo]
  );

  return { section, showTemple, selectSection };
}
