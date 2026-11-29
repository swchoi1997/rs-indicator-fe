import { useState } from 'react';
import {
  Home,
  LayoutDashboard,
  Users,
  Globe,
  TrendingUp,
  Layers,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  Check,
  type LucideIcon,
} from 'lucide-react';
import type { FlatMenuItem } from '../../types';
import { INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL } from '../../constants/menu';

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
  onSelectMenuItem,
}: MobileDockProps) {
  const [isSubMenuOpen, setIsSubMenuOpen] = useState(false);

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
    {
      id: 'INVESTOR',
      label: '수급',
      icon: Users,
      action: () => onSelectMenuItem('INVESTOR', INVESTOR_CUM_ITEM_CODE, INVESTOR_CUM_SYMBOL),
      isActive: activeCategory === 'INVESTOR',
    },
    {
      id: 'MACRO',
      label: '거시',
      icon: Globe,
      action: () => onSelectMenuItem('MACRO', 'US10Y', 'US10Y'),
      isActive: activeCategory === 'MACRO',
    },
    {
      id: 'MARKET',
      label: '지수',
      icon: TrendingUp,
      action: () => onSelectMenuItem('MARKET', 'KOSPI', 'KOSPI'),
      isActive: activeCategory === 'MARKET',
    },
    {
      id: 'STOCK',
      label: '종목',
      icon: Layers,
      action: () => onSelectMenuItem('STOCK', '005930', '005930'),
      isActive: activeCategory === 'STOCK' || activeCategory === 'STOCK_US',
    },
  ];

  return (
    <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-canvas border-t border-hairline transition-colors pb-[env(safe-area-inset-bottom)]">
      {/* 1단: 지표 이전 / 다음 스위처 (개별 지표 상세 뷰에서만 노출) */}
      {activeCategory !== 'HOME' && (
        <div className="flex items-center justify-between px-3 py-1.5 gap-2 border-b border-hairline">
          <button
            disabled={!hasPrev}
            onClick={() => prevItem && onSelectMenuItem(prevItem.categoryCode, prevItem.itemCode, prevItem.symbol)}
            className={`min-h-[36px] flex items-center gap-1 px-3 py-1.5 rounded-pill text-xs font-medium transition shrink-0 ${
              hasPrev
                ? 'bg-canvas text-ink border border-hairline hover:bg-surface-soft active:scale-95 cursor-pointer'
                : 'opacity-30 bg-surface-soft text-muted border border-hairline-soft cursor-not-allowed'
            }`}
            title={prevItem ? `이전: ${prevItem.title}` : '첫 지표'}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>이전</span>
          </button>

          {/* 현재 지표명 뱃지 (터치 시 해당 대 카테고리의 하위 지표 목록 바텀 시트 열기) */}
          <button
            onClick={() => setIsSubMenuOpen((prev) => !prev)}
            className="min-h-[36px] flex-1 min-w-0 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-pill bg-surface-soft hover:bg-hairline text-ink border border-hairline transition text-center cursor-pointer group active:scale-98"
            title={`${currentCategoryMeta.name} 세부 지표 목록 열기`}
          >
            <span className="text-xs font-semibold text-ink truncate">
              {currentItem ? currentItem.title.replace(/^[^>]+>\s*/, '') : '지표 선택'}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-muted shrink-0 transition-transform duration-200 ${
                isSubMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <button
            disabled={!hasNext}
            onClick={() => nextItem && onSelectMenuItem(nextItem.categoryCode, nextItem.itemCode, nextItem.symbol)}
            className={`min-h-[36px] flex items-center gap-1 px-3 py-1.5 rounded-pill text-xs font-medium transition shrink-0 ${
              hasNext
                ? 'bg-canvas text-ink border border-hairline hover:bg-surface-soft active:scale-95 cursor-pointer'
                : 'opacity-30 bg-surface-soft text-muted border border-hairline-soft cursor-not-allowed'
            }`}
            title={nextItem ? `다음: ${nextItem.title}` : '마지막 지표'}
          >
            <span>다음</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 2단: 6대 카테고리 퀵 탭 바 (알약 형태 탭 인디케이터) */}
      <nav className="grid grid-cols-6 px-1.5 py-1 gap-1 items-center">
        {mobileQuickTabs.map((tab) => {
          const IconComp = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={tab.action}
              className="flex flex-col items-center justify-center min-h-[48px] py-1 px-0.5 rounded-md transition-colors cursor-pointer active:scale-95 group select-none"
              aria-label={tab.label}
            >
              <div
                className={`w-12 h-6 rounded-pill transition-colors flex items-center justify-center ${
                  tab.isActive
                    ? 'bg-[#0075de] text-white shadow-flat'
                    : 'text-muted group-hover:text-ink group-hover:bg-surface-soft'
                }`}
              >
                <IconComp className="w-3.5 h-3.5" />
              </div>
              <span
                className={`text-[11px] mt-1 tracking-tight leading-none transition-colors ${
                  tab.isActive
                    ? 'font-semibold text-ink'
                    : 'font-normal text-muted group-hover:text-ink'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* 팝오버 열림 시 독 위쪽 본문 영역 클릭 시 닫기 백드롭 */}
      {isSubMenuOpen && activeCategory !== 'HOME' && (
        <div
          className="fixed inset-0 z-30 bg-overlay-scrim transition-opacity"
          onClick={() => setIsSubMenuOpen(false)}
        />
      )}

      {/* 모바일 대 카테고리 전용 하위 지표 컴팩트 플로팅 시트 */}
      {isSubMenuOpen && activeCategory !== 'HOME' && (
        <div className="absolute bottom-full left-3 right-3 mb-2 bg-surface rounded-panel border border-hairline p-3.5 max-h-[340px] flex flex-col transition-colors animate-slideUp z-50">
          <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-hairline shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-[#0075de] text-white flex items-center justify-center">
                {(() => {
                  const IconComp = currentCategoryMeta.icon;
                  return <IconComp className="w-3 h-3" />;
                })()}
              </div>
              <span className="text-xs font-semibold text-ink font-display">
                {currentCategoryMeta.name} 세부 지표
              </span>
              <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-pill bg-[#0075de]/10 text-[#0075de] dark:bg-[#0075de]/20 dark:text-[#62aef0] border border-[#0075de]/20">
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
              const cleanTitle = item.title.replace(/^[^>]+>\s*/, '');

              return (
                <button
                  key={item.itemCode}
                  onClick={() => {
                    onSelectMenuItem(item.categoryCode, item.itemCode, item.symbol);
                    setIsSubMenuOpen(false);
                  }}
                  className={`w-full min-h-[40px] flex items-center justify-between px-3.5 py-2 rounded-pill text-left transition cursor-pointer active:scale-[0.99] ${
                    isSelected
                      ? 'bg-[#0075de] text-white font-semibold shadow-flat'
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
