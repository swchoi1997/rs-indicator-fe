import { useEffect, useState, useMemo } from 'react';
import {
  Home,
  Activity,
  Briefcase,
  Globe,
  Layers,
  ChevronDown,
  Mail,
  Copy,
  Check,
  X,
  Sun,
  Moon,
  LayoutDashboard,
  Sparkles,
  Search,
  type LucideIcon,
  Gamepad2,
} from 'lucide-react';

import { getMenuTree, getTrackedStocks } from '../api';
import type { MenuCategory, TrackedStock, ThemeMode } from '../types';
import {
  DEFAULT_MENU_STRUCTURE,
  US_OTHER_ITEM,
} from '../constants/menu';
import { splitTrackedStocks } from '../constants/menuOrder';
import { withoutTempleCategory } from './layout/sectionModel';
import { ABOUT_PATH, GUIDE_PATH } from '../content/sitePages';

// 사이드바 맨 아래 사이트 링크 (TODO 035, 061)
const SITE_LINKS = [
  { href: ABOUT_PATH, label: '사이트 소개' },
  { href: GUIDE_PATH, label: '이용 가이드' },
  { href: '/privacy', label: '개인정보 처리방침' },
];

interface SidebarProps {
  activeCategory: string;
  activeItemCode: string;
  onSelectMenuItem: (categoryCode: string, itemCode: string, targetSymbol?: string) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

// Tailwind lg 브레이크포인트 (64rem = 1024px). PC 사이드바가 보이는 너비
const DESKTOP_QUERY = '(min-width: 64rem)';

const ICON_MAP: Record<string, LucideIcon> = {
  MARKET: Activity,
  INVESTOR: Briefcase,
  MACRO: Globe,
  STOCK: Layers,
  CUSTOM: Sparkles,
  FUN: Gamepad2,
};

interface StockGroupItem {
  id?: number; // '다른 종목 보기'(US_OTHER)는 DB 행이 아니라 id 없음
  item_code: string;
  item_name: string;
  target_symbol?: string;
}

interface StockGroup {
  title: string;
  categoryCode: string;
  badge: string;
  items: StockGroupItem[];
}

interface SidebarCategory {
  category_code: string;
  category_name: string;
  icon?: string;
  isGrouped?: boolean;
  groups?: StockGroup[];
  items?: {
    id: number;
    item_code: string;
    item_name: string;
    target_symbol?: string;
  }[];
}

export function Sidebar({
  activeCategory,
  activeItemCode,
  onSelectMenuItem,
  isMobileOpen,
  onCloseMobile,
  theme,
  onToggleTheme,
}: SidebarProps) {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [trackedStocks, setTrackedStocks] = useState<TrackedStock[]>([]);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({
    INVESTOR: true,
    MACRO: true,
    MARKET: true,
    STOCK: true,
  });

  useEffect(() => {
    getMenuTree()
      .then((data: MenuCategory[]) => setCategories(data))
      .catch((err: unknown) => console.error('Failed to load menu tree:', err));

    getTrackedStocks()
      .then((stocks: TrackedStock[]) => setTrackedStocks(stocks))
      .catch((err: unknown) => console.error('Failed to load tracked stocks in sidebar:', err));
  }, []);

  const toggleCategory = (catCode: string) => {
    setOpenCategories((prev) => ({
      ...prev,
      [catCode]: !prev[catCode],
    }));
  };

  const handleItemClick = (categoryCode: string, itemCode: string, targetSymbol?: string) => {
    onSelectMenuItem(categoryCode, itemCode, targetSymbol);
    // PC: 메뉴는 따로 스크롤되고 페이지는 그대로라, 새 화면이 맨 위부터 보이게 페이지를 올림 (TODO 071). 모바일은 그대로
    if (window.matchMedia(DESKTOP_QUERY).matches && window.scrollY > 0) {
      window.scrollTo({ top: 0 });
    }
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  const menuList: SidebarCategory[] = useMemo(() => {
    // 주식 기도원은 맨 위 탭에 있어 메뉴에서 뺌 (TODO 113)
    const baseList: MenuCategory[] = withoutTempleCategory(categories.length > 0 ? categories : DEFAULT_MENU_STRUCTURE);

    // 국내·미국 나누기와 '다른 종목 보기'는 이전/다음 순서와 같은 규칙 (constants/menuOrder.ts, TODO 032)
    const { domestic: domesticItems, us: usItems } = splitTrackedStocks(trackedStocks);

    // DB 메뉴의 STOCK 카테고리('관심 종목 리스트')는 그 자리(DB display_order)에 국내/미국 그룹으로 바꿔 넣음. 없으면 맨 뒤
    // 사용자 지표 카테고리는 공개된 항목이 있을 때만 표시
    const stockCategory: SidebarCategory = {
      category_code: 'STOCK',
      category_name: '관심 종목',
      isGrouped: true,
      groups: [
        {
          title: '국내 증시',
          categoryCode: 'STOCK',
          badge: '15분',
          items: domesticItems,
        },
        {
          title: '미국 증시',
          categoryCode: 'STOCK_US',
          // 미국 종목은 수집하지 않고 TradingView 지연 시세로 보여 줌 (TODO 025·028)
          badge: '지연 시세',
          items: usItems,
        },
      ],
    };

    const list: SidebarCategory[] = baseList
      .filter((cat) => cat.category_code !== 'CUSTOM' || (cat.items?.length ?? 0) > 0)
      .map((cat) =>
        cat.category_code === 'STOCK'
          ? stockCategory
          : {
              category_code: cat.category_code,
              category_name: cat.category_name,
              icon: cat.icon,
              items: cat.items?.map((it) => ({
                id: it.id,
                item_code: it.item_code,
                item_name: it.item_name,
                target_symbol: it.target_symbol,
              })),
            }
      );
    if (!list.some((cat) => cat.category_code === 'STOCK')) list.push(stockCategory);

    return list;
  }, [categories, trackedStocks]);

  const renderContent = () => (
    <>
      {/* 헤더 섹션: 미니멀 타이포그래피 */}
      <div className="p-4 border-b border-hairline flex items-center justify-between">
        <h2 className="font-mono text-xs font-medium text-muted">
          지표 메뉴 탐색
        </h2>
        {/* 모바일 닫기 버튼 */}
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden w-7 h-7 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-surface-soft transition-colors cursor-pointer"
            aria-label="메뉴 닫기"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {/* HOME 메뉴 */}
        <button
          type="button"
          onClick={() => handleItemClick('HOME', 'HOME')}
          className={`w-full flex items-center justify-between px-3.5 py-2 rounded-pill text-xs transition-colors cursor-pointer ${
            activeCategory === 'HOME' && activeItemCode !== 'SUMMARY'
              ? 'bg-surface-soft border border-hairline text-ink font-medium'
              : 'border border-transparent text-muted hover:text-ink hover:bg-surface-soft'
          }`}
        >
          <div className="flex items-center space-x-3">
            <Home className="w-4 h-4" />
            <span>HOME</span>
          </div>
        </button>

        {/* 전체 요약 메뉴 */}
        <button
          type="button"
          onClick={() => handleItemClick('HOME', 'SUMMARY')}
          className={`w-full flex items-center justify-between px-3.5 py-2 rounded-pill text-xs transition-colors cursor-pointer ${
            activeCategory === 'HOME' && activeItemCode === 'SUMMARY'
              ? 'bg-surface-soft border border-hairline text-ink font-medium'
              : 'border border-transparent text-muted hover:text-ink hover:bg-surface-soft'
          }`}
        >
          <div className="flex items-center space-x-3">
            <LayoutDashboard className="w-4 h-4" />
            <span>전체 요약</span>
          </div>
        </button>

        {/* 대카테고리 & 소카테고리 리스트 */}
        {menuList.map((cat) => {
          const IconComp = ICON_MAP[cat.category_code] || Activity;
          const isCategoryActive =
            activeCategory === cat.category_code ||
            (cat.category_code === 'STOCK' && (activeCategory === 'STOCK' || activeCategory === 'STOCK_US'));
          const isOpen = openCategories[cat.category_code] ?? true;

          return (
            <div key={cat.category_code} className="space-y-0.5 pt-1">
              {/* 대카테고리 아코디언 토글 버튼 */}
              <button
                type="button"
                onClick={() => toggleCategory(cat.category_code)}
                className={`w-full flex items-center justify-between px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  isCategoryActive
                    ? 'text-ink'
                    : 'text-muted hover:text-ink hover:bg-surface-soft/60'
                }`}
              >
                <div className="flex items-center space-x-2.5">
                  <IconComp className="w-3.5 h-3.5" />
                  <span className="tracking-tight">{cat.category_name}</span>
                </div>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-muted transition-transform duration-150 ${
                    isOpen ? '' : '-rotate-90'
                  }`}
                />
              </button>

              {/* 소카테고리 세부 항목 목록 */}
              {isOpen && (
                cat.isGrouped && cat.groups ? (
                  /* 관심종목 하위 서브 그룹 (국내 증시 / 미국 증시) */
                  <div className="pl-3 pr-1 py-1 space-y-2 border-l border-hairline ml-3.5">
                    {cat.groups.map((group) => (
                      <div key={group.title} className="space-y-1">
                        <div className="flex items-center justify-between px-2 pt-1 pb-0.5">
                          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-muted">
                            {group.title}
                          </span>
                          <span className="font-mono text-[11px] text-muted tracking-tight tabular-nums">
                            {group.badge}
                          </span>
                        </div>
                        <div className="space-y-0.5">
                          {group.items.map((item) => {
                            const isItemActive = activeCategory === group.categoryCode && activeItemCode === item.item_code;
                            return (
                              <button
                                key={item.id || item.item_code}
                                type="button"
                                onClick={() =>
                                  handleItemClick(group.categoryCode, item.item_code, item.target_symbol)
                                }
                                className={`w-full text-xs px-3 py-1.5 rounded-pill cursor-pointer transition-colors text-left flex items-center justify-between ${
                                  isItemActive
                                    ? 'bg-surface-soft border border-hairline text-ink font-medium'
                                    : 'border border-transparent text-muted hover:text-ink hover:bg-surface-soft'
                                }`}
                              >
                                {item.item_code === US_OTHER_ITEM ? (
                                  <span className="flex items-center gap-1.5 min-w-0">
                                    <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    <span className="truncate">{item.item_name}</span>
                                  </span>
                                ) : (
                                  <span className="truncate">{item.item_name}</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  cat.items && cat.items.length > 0 && (
                    <div className="pl-3 pr-1 py-0.5 space-y-0.5 border-l border-hairline ml-3.5">
                      {cat.items.map((item) => {
                        const isItemActive = activeItemCode === item.item_code;
                        return (
                          <button
                            key={item.id || item.item_code}
                            type="button"
                            onClick={() =>
                              handleItemClick(cat.category_code, item.item_code, item.target_symbol)
                            }
                            className={`w-full text-xs px-3 py-1.5 rounded-pill cursor-pointer transition-colors text-left flex items-center justify-between ${
                              isItemActive
                                ? 'bg-surface-soft border border-hairline text-ink font-medium'
                                : 'border border-transparent text-muted hover:text-ink hover:bg-surface-soft'
                            }`}
                          >
                            <span className="truncate">{item.item_name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )
                )
              )}
            </div>
          );
        })}
      </nav>

      {/* 라이트 / 다크 테마 전환 알약 토글 버튼 */}
      <div className="px-3 pt-2">
        <button
          id="theme-toggle-btn"
          type="button"
          onClick={onToggleTheme}
          className="w-full flex items-center justify-center space-x-2 py-2 px-4 rounded-pill text-xs font-medium transition-colors bg-surface border border-hairline text-ink hover:bg-surface-soft cursor-pointer"
          title="라이트/다크 테마 모드 전환"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-ink" />
              <span>라이트 모드로 전환</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-ink" />
              <span>다크 모드로 전환</span>
            </>
          )}
        </button>
      </div>

      {/* 사이드바 하단 미니멀 푸터 (박스형 카드 제거, 미니멀 클린 타이포그래피 적용) */}
      <div className="p-3 border-t border-hairline mt-2">
        <div className="flex items-center justify-between font-mono text-[11px] text-muted">
          <a
            href="mailto:choisw1997@gmail.com"
            className="hover:text-ink transition-colors truncate flex items-center gap-1.5"
            title="이메일 문의: choisw1997@gmail.com"
          >
            <Mail className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">choisw1997@gmail.com</span>
          </a>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText('choisw1997@gmail.com');
              setCopiedEmail(true);
              setTimeout(() => setCopiedEmail(false), 2000);
            }}
            className="hover:text-ink transition-colors cursor-pointer shrink-0 ml-1.5"
            title="이메일 주소 복사"
          >
            {copiedEmail ? (
              <span className="text-semantic-success flex items-center gap-0.5">
                <Check className="w-3 h-3" /> 복사됨
              </span>
            ) : (
              <span className="flex items-center gap-0.5">
                <Copy className="w-3 h-3" /> 복사
              </span>
            )}
          </button>
        </div>
        {/* 사이트 소개·이용 가이드 (TODO 061), 개인정보 처리방침 (TODO 035). 모바일 메뉴도 같은 내용을 씀 */}
        <div className="mt-1 flex flex-wrap items-center gap-x-3">
          {SITE_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="flex items-center min-h-11 lg:min-h-0 lg:py-1 text-[11px] text-muted hover:text-ink transition-colors"
            >
              {link.label}
            </a>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* 1. PC 데스크탑 고정 사이드바: 헤더(lg:h-16) 아래에 붙어 있고, 메뉴(nav)만 안에서 따로 스크롤 (TODO 071) */}
      <aside className="hidden lg:flex w-64 bg-canvas border-r border-hairline flex-col shrink-0 sticky top-16 self-start h-[calc(100vh-4rem)]">
        {renderContent()}
      </aside>

      {/* 2. 모바일 슬라이드 드로어 사이드바 */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* 어두운 배경 오버레이 (블러 제거, 플랫 스크림 적용) */}
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-overlay-scrim transition-opacity"
          />

          {/* 슬라이드 드로어 본체 (헤비 섀도우 제거, 헤어라인 적용) */}
          <div className="relative w-[calc(18rem+env(safe-area-inset-left))] max-w-[82vw] pl-[env(safe-area-inset-left)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] bg-canvas border-r border-hairline h-full flex flex-col z-10 animate-fadeIn">
            {renderContent()}
          </div>
        </div>
      )}
    </>
  );
}
