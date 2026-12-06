import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import dayjs from 'dayjs';
import {
  ORDERED_MENU_ITEMS,
  INVESTOR_CUM_ITEM_CODE,
  getCategoryMeta,
  isCustomMenuItem,
  normalizeItemCode,
} from '../constants/menu';
import { sendAnalyticsPing } from '../utils/analytics';
import { nextRangeOnPeriodChange, type WidenedRange } from '../utils/periodRange';
import { HOME_NAV, buildRoutePath, parseLocation } from '../utils/routePath';
import type { FlatMenuItem, PeriodType } from '../types';

interface NavigationState {
  category: string;
  item: string;
  symbol: string;
}

// 화면 상태 → history.state (주소는 경로 방식, TODO 045)
const historyEntry = (nav: NavigationState) => ({ category: nav.category, item: nav.item, symbol: nav.symbol });

const getInitialNavigation = (): NavigationState => {
  if (typeof window !== 'undefined') {
    // 주소 우선: 경로(/stock/005930) 또는 예전 쿼리(?category=…). 루트('/')는 아래 localStorage 로 마지막 화면 복원
    try {
      const { pathname, search } = window.location;
      if (pathname !== '/' || search) {
        const fromUrl = parseLocation(pathname, search);
        // 알 수 없는 경로는 홈으로 (주소는 마운트 때 '/'로 바뀜)
        return fromUrl ?? HOME_NAV;
      }
    } catch {
      // fallback
    }

    try {
      const storedCategory = localStorage.getItem('activeCategory') || 'HOME';
      const rawStoredItem =
        localStorage.getItem('activeItemCode') ||
        (storedCategory === 'HOME' ? 'HOME' : INVESTOR_CUM_ITEM_CODE);
      const storedItem = normalizeItemCode(rawStoredItem);
      const storedSymbol =
        storedItem === rawStoredItem
          ? localStorage.getItem('targetSymbol') || storedItem
          : storedItem;

      return {
        category: storedCategory,
        item: storedItem,
        symbol: storedSymbol,
      };
    } catch {
      // fallback
    }
  }

  return {
    category: 'HOME',
    item: 'HOME',
    symbol: 'HOME',
  };
};

/** menuItems: 이전/다음·하위 목록에 쓰는 메뉴 순서 (실제 메뉴는 useMenuOrder, 기본은 고정 목록. TODO 032) */
export function useNavigation(menuItems: FlatMenuItem[] = ORDERED_MENU_ITEMS) {
  const initial = useMemo(() => getInitialNavigation(), []);
  const [activeCategory, setActiveCategory] = useState<string>(initial.category);
  const [activeItemCode, setActiveItemCode] = useState<string>(initial.item);
  const [targetSymbol, setTargetSymbol] = useState<string>(initial.symbol);

  // 일봉 / 주봉 상태 (누적 수급은 주봉 고정)
  const [periodType, setPeriodType] = useState<PeriodType>(() => {
    return initial.item === INVESTOR_CUM_ITEM_CODE ? 'W' : 'D';
  });

  // 조회 기간 상태
  const [startDate, setStartDate] = useState<string>(() => {
    if (initial.item === 'INVESTOR_NET') {
      return dayjs().subtract(1, 'month').format('YYYYMMDD');
    }
    // 기준금리 비교 기본 3년
    if (initial.item === 'POLICY_RATES') {
      return dayjs().subtract(3, 'year').format('YYYYMMDD');
    }
    // 봉차트(거시·지수·종목) 기본 화면은 최근 6개월 (과거는 드래그로 확인)
    if (
      initial.category === 'MACRO' ||
      initial.category === 'MARKET' ||
      initial.category === 'STOCK' ||
      initial.category === 'STOCK_US' ||
      initial.category === 'CUSTOM' ||
      isCustomMenuItem(initial.item)
    ) {
      return dayjs().subtract(6, 'month').format('YYYYMMDD');
    }
    return dayjs().subtract(2, 'year').format('YYYYMMDD');
  });

  const [endDate, setEndDate] = useState<string>(() => dayjs().format('YYYYMMDD'));

  // 메뉴 전환 로직
  const applyMenuItemSelection = useCallback(
    (
      categoryCode: string,
      rawItemCode: string,
      symbol?: string,
      pushToHistory = true
    ) => {
      const itemCode = normalizeItemCode(rawItemCode);
      const nextSymbol = (itemCode === rawItemCode ? symbol : undefined) || itemCode;
      setActiveCategory(categoryCode);
      setActiveItemCode(itemCode);
      setTargetSymbol(nextSymbol);

      try {
        localStorage.setItem('activeCategory', categoryCode);
        localStorage.setItem('activeItemCode', itemCode);
        localStorage.setItem('targetSymbol', nextSymbol);
      } catch {
        // ignore
      }

      const nav = { category: categoryCode, item: itemCode, symbol: nextSymbol };
      const newUrl = buildRoutePath(nav);
      try {
        if (pushToHistory) {
          if (`${window.location.pathname}${window.location.search}` !== newUrl) {
            window.history.pushState(historyEntry(nav), '', newUrl);
          }
        } else {
          window.history.replaceState(historyEntry(nav), '', newUrl);
        }
      } catch (e) {
        console.warn('Failed to update browser history:', e);
      }

      // 주봉 고정 및 기본 기간 설정 (누적 수급 기본 2년, 이후 사용자 변경 가능)
      if (itemCode === INVESTOR_CUM_ITEM_CODE) {
        setPeriodType('W');
        setStartDate(dayjs().subtract(2, 'year').format('YYYYMMDD'));
      } else {
        setPeriodType('D');
        if (itemCode === 'INVESTOR_NET') {
          setStartDate(dayjs().subtract(1, 'month').format('YYYYMMDD'));
        } else if (itemCode === 'POLICY_RATES') {
          // 기준금리 비교 기본 3년
          setStartDate(dayjs().subtract(3, 'year').format('YYYYMMDD'));
        } else if (
          categoryCode === 'MACRO' ||
          categoryCode === 'MARKET' ||
          categoryCode === 'STOCK' ||
          categoryCode === 'STOCK_US' ||
          categoryCode === 'CUSTOM' ||
          isCustomMenuItem(itemCode)
        ) {
          // 봉차트 기본 화면은 최근 6개월
          setStartDate(dayjs().subtract(6, 'month').format('YYYYMMDD'));
        }
      }

      sendAnalyticsPing(newUrl);
    },
    []
  );

  const navigateTo = useCallback(
    (categoryCode: string, itemCode: string, symbol?: string) => {
      applyMenuItemSelection(categoryCode, itemCode, symbol, true);
    },
    [applyMenuItemSelection]
  );

  // 지금 화면을 주소에 맞춤 (예전 쿼리 주소·알 수 없는 경로·루트 복원을 새 경로로 바꿈) + 브라우저 popstate 감지
  useEffect(() => {
    const nav = { category: activeCategory, item: activeItemCode, symbol: targetSymbol };
    try {
      window.history.replaceState(historyEntry(nav), '', buildRoutePath(nav));
    } catch {
      // fallback
    }

    sendAnalyticsPing();

    const handlePopState = () => {
      try {
        const next = parseLocation(window.location.pathname, window.location.search) ?? HOME_NAV;
        applyMenuItemSelection(next.category, next.item, next.symbol, false);
      } catch (err) {
        console.error('Error handling popstate:', err);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeCategory, activeItemCode, targetSymbol, applyMenuItemSelection]);

  // 봉 주기 전환 (TODO 044·047): 봉차트 화면에서 주봉을 고르면 최소 최근 12개월이 보이게 넓히고, 나가면 되돌림
  const isCandleScreen =
    activeCategory === 'MACRO' ||
    activeCategory === 'MARKET' ||
    activeCategory === 'STOCK' ||
    activeCategory === 'STOCK_US' ||
    activeCategory === 'CUSTOM' ||
    isCustomMenuItem(activeItemCode);
  // 주봉·월봉에서 나갈 때 원래 기간으로 되돌리려고 넓힌 기록을 둠 (TODO 047, 046)
  const widenedRef = useRef<WidenedRange | null>(null);
  const changePeriodType = useCallback(
    (next: PeriodType) => {
      setPeriodType(next);
      if (!isCandleScreen) return;
      const result = nextRangeOnPeriodChange(next, startDate, widenedRef.current);
      widenedRef.current = result.widened;
      setStartDate(result.startDate);
    },
    [isCandleScreen, startDate]
  );

  // 빠른 기간 선택 핸들러
  const handleQuickPeriodSelect = useCallback(
    (amount: number, unit: 'month' | 'year' | 'day') => {
      const today = dayjs().format('YYYYMMDD');
      const past = dayjs().subtract(amount, unit).format('YYYYMMDD');
      setEndDate(today);
      setStartDate(past);
    },
    []
  );

  // 전체 메뉴 순서 인덱스 탐색 및 이전/다음 버튼 정보 계산
  const currentIndex = useMemo(() => {
    return menuItems.findIndex(
      (item) => item.categoryCode === activeCategory && item.itemCode === activeItemCode
    );
  }, [menuItems, activeCategory, activeItemCode]);

  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < menuItems.length - 1;

  const prevItem = hasPrev ? menuItems[currentIndex - 1] : null;
  const nextItem = hasNext ? menuItems[currentIndex + 1] : null;
  const currentItem = currentIndex >= 0 ? menuItems[currentIndex] : null;

  // 현재 활성 대 카테고리에 속한 하위 세부 지표 목록
  const currentCategorySubItems = useMemo(() => {
    if (activeCategory === 'HOME') return [];
    if (activeCategory === 'STOCK' || activeCategory === 'STOCK_US') {
      return menuItems.filter(
        (item) => item.categoryCode === 'STOCK' || item.categoryCode === 'STOCK_US'
      );
    }
    return menuItems.filter((item) => item.categoryCode === activeCategory);
  }, [menuItems, activeCategory]);

  // 현재 활성 대 카테고리 메타 정보
  const currentCategoryMeta = useMemo(() => getCategoryMeta(activeCategory), [activeCategory]);

  return {
    activeCategory,
    activeItemCode,
    targetSymbol,
    periodType,
    setPeriodType,
    changePeriodType,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    navigateTo,
    applyMenuItemSelection,
    handleQuickPeriodSelect,
    currentIndex,
    hasPrev,
    hasNext,
    prevItem,
    nextItem,
    currentItem,
    currentCategorySubItems,
    currentCategoryMeta,
  };
}
