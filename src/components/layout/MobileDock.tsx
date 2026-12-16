import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Home,
  LayoutDashboard,
  Users,
  Globe,
  TrendingUp,
  Layers,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  Check,
  type LucideIcon,
} from 'lucide-react';
import type { FlatMenuItem } from '../../types';
import { DOCK_IDLE_EXPAND_MS, DOCK_ROOMY_COUNT, buildDockTabs, dockItemTitle, nextDockCompact, type DockIconKey } from './mobileDockModel';

// 분류 버튼 아이콘 (사이드바와 같은 모양)
const DOCK_ICONS: Record<DockIconKey, LucideIcon> = {
  INVESTOR: Users,
  MACRO: Globe,
  MARKET: TrendingUp,
  STOCK: Layers,
  CUSTOM: Sparkles,
  OTHER: Activity,
};

interface MobileDockProps {
  activeCategory: string;
  activeItemCode: string;
  hasPrev: boolean;
  hasNext: boolean;
  prevItem: FlatMenuItem | null;
  nextItem: FlatMenuItem | null;
  /** 지금 보는 메뉴 항목 (실제 메뉴 순서 기준, 없으면 null. TODO 032) */
  currentItem: FlatMenuItem | null;
  currentCategoryMeta: { name: string; icon: LucideIcon };
  currentCategorySubItems: FlatMenuItem[];
  /** 사이드바와 같은 메뉴 순서. 아래 버튼을 이 순서로 만든다 (TODO 060) */
  menuOrder: FlatMenuItem[];
  onSelectMenuItem: (categoryCode: string, itemCode: string, symbol?: string) => void;
}

export function MobileDock({
  activeCategory,
  activeItemCode,
  hasPrev,
  hasNext,
  prevItem,
  nextItem,
  currentItem,
  currentCategoryMeta,
  currentCategorySubItems,
  menuOrder,
  onSelectMenuItem,
}: MobileDockProps) {
  const [isSubMenuOpen, setIsSubMenuOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  // 메뉴를 옮기면 펼친 상태로 (렌더 중 이전 값과 비교해 상태 조정)
  const navKey = `${activeCategory}:${activeItemCode}`;
  const [shownNavKey, setShownNavKey] = useState(navKey);
  if (shownNavKey !== navKey) {
    setShownNavKey(navKey);
    setCompact(false);
  }

  // 스크롤: 아래로 내리면 줄이고, 위로 올리거나 맨 위·잠시 멈추면 펼침 (TODO 040)
  // 모바일은 본문이 길면 문서 전체(window)가, 화면 높이가 고정될 때는 <main>이 스크롤하므로 둘 다 봄
  useEffect(() => {
    const main = rootRef.current?.closest('main');
    let idle: number | undefined;
    const watch = (target: HTMLElement | Window, topOf: () => number) => {
      let last = topOf();
      const onScroll = () => {
        const top = topOf();
        const delta = top - last;
        last = top;
        setCompact((prev) => nextDockCompact(prev, { scrollTop: top, delta }));
        window.clearTimeout(idle);
        idle = window.setTimeout(() => setCompact(false), DOCK_IDLE_EXPAND_MS);
      };
      target.addEventListener('scroll', onScroll, { passive: true });
      return () => target.removeEventListener('scroll', onScroll);
    };
    const stops = [watch(window, () => window.scrollY), ...(main ? [watch(main, () => main.scrollTop)] : [])];
    return () => {
      stops.forEach((stop) => stop());
      window.clearTimeout(idle);
    };
  }, []);

  // 홈·요약은 고정, 그 뒤는 메뉴 편집 순서대로 분류마다 하나 (재미 제외, TODO 060)
  const dockTabs = useMemo(() => buildDockTabs(menuOrder), [menuOrder]);
  const activeDockId = activeCategory === 'STOCK_US' ? 'STOCK' : activeCategory;
  const mobileQuickTabs = [
    {
      id: 'HOME',
      label: '홈',
      icon: Home,
      action: () => onSelectMenuItem('HOME', 'HOME', 'HOME'),
      isActive: activeCategory === 'HOME' && activeItemCode !== 'SUMMARY',
    },
    {
      id: 'SUMMARY',
      label: '요약',
      icon: LayoutDashboard,
      action: () => onSelectMenuItem('HOME', 'SUMMARY', 'SUMMARY'),
      isActive: activeCategory === 'HOME' && activeItemCode === 'SUMMARY',
    },
    ...dockTabs.map((tab) => ({
      id: tab.id,
      label: tab.label,
      icon: DOCK_ICONS[tab.iconKey],
      action: () => onSelectMenuItem(tab.target.categoryCode, tab.target.itemCode, tab.target.symbol),
      isActive: activeDockId === tab.id,
    })),
  ];
  // 버튼이 많으면 좁히고, 그래도 넘치면 바 안에서 옆으로 밂 (화면 전체 가로 스크롤은 없음)
  const narrow = mobileQuickTabs.length > DOCK_ROOMY_COUNT;
  const navRef = useRef<HTMLElement>(null);

  // 지금 보는 분류 버튼이 바 안에서 보이게
  useEffect(() => {
    const el = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeDockId, activeItemCode, dockTabs.length]);

  // 아래로 스크롤하면 탭 글자를 숨긴 작은 아일랜드로 (세부 지표 시트가 열려 있으면 펼친 채로)
  const isCompact = compact && !isSubMenuOpen;
  const titleOf = (item: FlatMenuItem | null) => (item ? dockItemTitle(item.title) : '');

  return (
    <div
      ref={rootRef}
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 pointer-events-none flex flex-col items-center gap-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pb-[calc(12px+env(safe-area-inset-bottom))]"
    >
      {/* 위 알약: 지표 이전 / 지표명(세부 지표 시트) / 다음 (개별 지표 화면에서만)
          지표명 길이와 상관없이 폭을 고정해 좌우 화살표 자리가 움직이지 않게 함 (긴 이름은 말줄임) */}
      {activeCategory !== 'HOME' && (
        <div className="pointer-events-auto w-72 max-w-full h-10 flex items-center rounded-pill border border-hairline bg-surface/90 backdrop-blur-md shadow-float transition-colors">
          <button
            disabled={!hasPrev}
            onClick={() => prevItem && onSelectMenuItem(prevItem.categoryCode, prevItem.itemCode, prevItem.symbol)}
            className={`w-11 h-10 shrink-0 flex items-center justify-center rounded-pill transition ${
              hasPrev ? 'text-ink hover:bg-surface-soft active:scale-95 cursor-pointer' : 'text-subtle opacity-40 cursor-not-allowed'
            }`}
            aria-label={prevItem ? `이전 지표: ${titleOf(prevItem)}` : '이전 지표 없음'}
            title={prevItem ? `이전: ${titleOf(prevItem)}` : '첫 지표'}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            onClick={() => setIsSubMenuOpen((prev) => !prev)}
            className="flex-1 min-w-0 h-10 flex items-center justify-center gap-1.5 px-2 rounded-pill text-ink hover:bg-surface-soft active:scale-[0.98] transition cursor-pointer"
            title={`${currentCategoryMeta.name} 세부 지표 목록 열기`}
            aria-expanded={isSubMenuOpen}
          >
            <span className="text-xs font-semibold truncate">{currentItem ? titleOf(currentItem) : '지표 선택'}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-muted shrink-0 transition-transform duration-200 motion-reduce:transition-none ${isSubMenuOpen ? 'rotate-180' : ''}`}
            />
          </button>

          <button
            disabled={!hasNext}
            onClick={() => nextItem && onSelectMenuItem(nextItem.categoryCode, nextItem.itemCode, nextItem.symbol)}
            className={`w-11 h-10 shrink-0 flex items-center justify-center rounded-pill transition ${
              hasNext ? 'text-ink hover:bg-surface-soft active:scale-95 cursor-pointer' : 'text-subtle opacity-40 cursor-not-allowed'
            }`}
            aria-label={nextItem ? `다음 지표: ${titleOf(nextItem)}` : '다음 지표 없음'}
            title={nextItem ? `다음: ${titleOf(nextItem)}` : '마지막 지표'}
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 아래 아일랜드: 홈·요약 + 메뉴 편집 순서의 분류 바로가기 (스크롤 내리면 아이콘만 남는 작은 크기) */}
      <nav
        ref={navRef}
        className={`pointer-events-auto max-w-full flex items-center gap-0.5 px-1.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-pill border border-hairline bg-surface/90 backdrop-blur-md shadow-float transition-[height,background-color] duration-200 motion-reduce:transition-none ${
          isCompact ? 'h-11' : 'h-[52px]'
        }`}
        aria-label="바로가기"
      >
        {mobileQuickTabs.map((tab) => {
          const IconComp = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={tab.action}
              className={`${narrow ? 'w-11' : 'w-12'} h-full shrink-0 flex flex-col items-center justify-center gap-1 rounded-pill transition-colors cursor-pointer active:scale-95 group select-none`}
              aria-label={tab.label}
              aria-current={tab.isActive ? 'page' : undefined}
            >
              <span
                className={`w-10 h-6 rounded-pill transition-colors flex items-center justify-center ${
                  tab.isActive ? 'bg-(--color-notion-blue) text-white' : 'text-muted group-hover:text-ink group-hover:bg-surface-soft'
                }`}
              >
                <IconComp className="w-3.5 h-3.5" />
              </span>
              {!isCompact && (
                <span
                  className={`text-[10px] tracking-tight leading-none transition-colors ${
                    tab.isActive ? 'font-semibold text-ink' : 'font-normal text-muted group-hover:text-ink'
                  }`}
                >
                  {tab.label}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* 팝오버 열림 시 독 위쪽 본문 영역 클릭 시 닫기 백드롭 */}
      {isSubMenuOpen && activeCategory !== 'HOME' && (
        <div
          className="pointer-events-auto fixed inset-0 -z-10 bg-overlay-scrim transition-opacity"
          onClick={() => setIsSubMenuOpen(false)}
        />
      )}

      {/* 모바일 대 카테고리 전용 하위 지표 컴팩트 플로팅 시트 */}
      {isSubMenuOpen && activeCategory !== 'HOME' && (
        <div className="pointer-events-auto absolute bottom-full left-3 right-3 mb-2 bg-surface rounded-panel border border-hairline p-3.5 max-h-[340px] flex flex-col transition-colors animate-slideUp z-50">
          <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-hairline shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-(--color-notion-blue) text-white flex items-center justify-center">
                {(() => {
                  const IconComp = currentCategoryMeta.icon;
                  return <IconComp className="w-3 h-3" />;
                })()}
              </div>
              <span className="text-xs font-semibold text-ink font-display">
                {currentCategoryMeta.name} 세부 지표
              </span>
              <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-pill bg-(--color-notion-blue)/10 text-(--color-notion-blue) dark:bg-(--color-notion-blue)/20 dark:text-(--color-sticker-sky) border border-(--color-notion-blue)/20">
                {currentCategorySubItems.length}
              </span>
            </div>
            <button
              onClick={() => setIsSubMenuOpen(false)}
              className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-surface-soft text-muted hover:text-ink transition cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-y-auto space-y-1 max-h-[240px] pr-0.5">
            {currentCategorySubItems.map((item) => {
              const isSelected = activeItemCode === item.itemCode;
              const cleanTitle = dockItemTitle(item.title);

              return (
                <button
                  key={item.itemCode}
                  onClick={() => {
                    onSelectMenuItem(item.categoryCode, item.itemCode, item.symbol);
                    setIsSubMenuOpen(false);
                  }}
                  className={`w-full min-h-[40px] flex items-center justify-between px-3.5 py-2 rounded-pill text-left transition cursor-pointer active:scale-[0.99] ${
                    isSelected
                      ? 'bg-(--color-notion-blue) text-white font-semibold shadow-flat'
                      : 'bg-surface-soft text-ink hover:bg-hairline border border-hairline'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {item.categoryCode === 'STOCK' && (
                      <span className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded-full border border-hairline bg-canvas text-muted shrink-0">
                        KR
                      </span>
                    )}
                    {item.categoryCode === 'STOCK_US' && (
                      <span className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded-full border border-hairline bg-canvas text-muted shrink-0">
                        US
                      </span>
                    )}
                    <span className="text-xs truncate">{cleanTitle}</span>
                  </div>

                  {isSelected ? (
                    <div className="flex items-center gap-1 shrink-0 font-semibold text-xs">
                      <span>선택됨</span>
                      <Check className="w-3.5 h-3.5" />
                    </div>
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-muted shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
