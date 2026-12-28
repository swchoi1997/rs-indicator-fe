import { Suspense, lazy, useState } from 'react';
import dayjs from 'dayjs';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { isTempleNav } from './utils/siteRoute';
import { useTheme } from './hooks/useTheme';
import { useNavigation } from './hooks/useNavigation';
import { useMenuOrder } from './hooks/useMenuOrder';
import { useDocumentMeta } from './hooks/useDocumentMeta';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { HomePage } from './components/home/HomePage';
import { DateRangeControls } from './components/common/DateRangeControls';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { IndicatorDoc } from './components/content/IndicatorDoc';
import { MobileDock } from './components/layout/MobileDock';
import { PopupHost } from './components/notice/PopupHost';
import { INVESTOR_CUM_ITEM_CODE, customCodeFromItem, isCustomMenuItem } from './constants/menu';

import { InvestorCumulativeView } from './components/views/InvestorCumulativeView';
import { cumMarketFromSymbol } from './components/views/investorCumulativeModel';
import { InvestorDailyNetView } from './components/views/InvestorDailyNetView';
import { InvestorNetView } from './components/views/InvestorNetView';
import { MacroIndicatorView } from './components/views/MacroIndicatorView';
import { MarketIndexView } from './components/views/MarketIndexView';
import { PolicyRatesView } from './components/views/PolicyRatesView';
import { MacroSeriesGroupView } from './components/views/MacroSeriesGroupView';
import { StockCandleView } from './components/views/StockCandleView';
import { CustomIndicatorView } from './components/views/CustomIndicatorView';
import { WhatIfView } from './components/fun/WhatIfView';
import { VoteView } from './components/fun/VoteView';
import { LoadingSpinner } from './components/common/LoadingSpinner';

// 차트 러너 (TODO 062·064): three.js 가 이 화면 묶음에만 들어가게 지연 로드.
// 2026-12-09 사용자 요청으로 꺼 둠: 메뉴에서 빠지고 /fun/runner 로 들어와도 열리지 않음. 다시 켜려면 true + 메뉴 행 is_active=1
const RUNNER_ENABLED = false;
const RunnerView = lazy(() => import('./components/fun/runner/RunnerView'));

// 비밀번호가 필요한 지표 화면 전체. 주식 기도원은 공개 화면이라 따로 있음 (TempleApp, TODO 133)
export default function App({ onOpenTemple }: { onOpenTemple: () => void }) {
  const { theme, toggleTheme } = useTheme();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  // 주체별 순매수 (1일) 조회 날짜: 제목 줄과 화면이 같은 값을 사용
  const [intradayDate, setIntradayDate] = useState<string>(() => dayjs().format('YYYY-MM-DD'));
  // 이전/다음·모바일 메뉴 순서: 사이드바와 같은 실제 메뉴 (TODO 032)
  const menuOrder = useMenuOrder();

  const {
    activeCategory,
    activeItemCode,
    targetSymbol,
    periodType,
    changePeriodType,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    navigateTo: navigateIndicator,
    handleQuickPeriodSelect,
    hasPrev,
    hasNext,
    prevItem,
    nextItem,
    currentItem,
    currentCategorySubItems,
    currentCategoryMeta,
  } = useNavigation(menuOrder);
  // 홈의 기도원 카드처럼 지표 화면 안의 기도원 링크는 공개 화면으로
  const navigateTo = (category: string, item: string, symbol?: string) =>
    isTempleNav({ category, item }) ? onOpenTemple() : navigateIndicator(category, item, symbol);
  // 탭 제목·검색/공유용 meta 를 지금 화면에 맞춤 (TODO 050)
  useDocumentMeta(activeCategory, activeItemCode, targetSymbol, currentItem);

  const renderView = () => {
    // 사용자 지표는 메뉴 편집에서 어느 카테고리에든 넣을 수 있어 카테고리보다 먼저 판별
    if (activeCategory === 'CUSTOM' || isCustomMenuItem(activeItemCode)) {
      return (
        <CustomIndicatorView
          code={targetSymbol || customCodeFromItem(activeItemCode)}
          startDate={startDate}
          endDate={endDate}
          periodType={periodType}
          onPeriodTypeChange={changePeriodType}
          theme={theme}
          refreshKey={refreshKey}
        />
      );
    }

    // 재미 (TODO 053): 날짜 선택 줄 없이 자체 입력
    if (activeCategory === 'FUN' && activeItemCode === 'WHAT_IF') return <WhatIfView />;
    if (activeCategory === 'FUN' && activeItemCode === 'VOTE') return <VoteView />;
    if (RUNNER_ENABLED && activeCategory === 'FUN' && activeItemCode === 'RUNNER') {
      return (
        <Suspense fallback={<LoadingSpinner message="게임을 불러오는 중입니다..." />}>
          <RunnerView theme={theme} onNavigate={navigateTo} />
        </Suspense>
      );
    }

    if (activeCategory === 'INVESTOR') {
      // 주소의 시장으로 열고, 주소가 바뀌면 다시 엶
      const investorMarket = targetSymbol === 'KOSDAQ' ? 'KOSDAQ' : 'KOSPI';
      if (activeItemCode === INVESTOR_CUM_ITEM_CODE) {
        const cumMarket = cumMarketFromSymbol(targetSymbol);
        return (
          <InvestorCumulativeView
            key={cumMarket}
            initialMarket={cumMarket}
            startDate={startDate}
            endDate={endDate}
            theme={theme}
            refreshKey={refreshKey}
          />
        );
      }
      if (activeItemCode === 'INVESTOR_DAILY_NET') {
        return (
          <InvestorDailyNetView
            key={investorMarket}
            theme={theme}
            refreshKey={refreshKey}
            intradayDate={intradayDate}
            onIntradayDateChange={setIntradayDate}
            initialMarket={investorMarket}
          />
        );
      }
      if (activeItemCode === 'INVESTOR_NET') {
        return (
          <InvestorNetView
            key={investorMarket}
            initialMarket={investorMarket}
            startDate={startDate}
            endDate={endDate}
            periodType={periodType}
            theme={theme}
            refreshKey={refreshKey}
          />
        );
      }
    }

    if (activeCategory === 'MACRO') {
      if (activeItemCode === 'INFLATION' || activeItemCode === 'EMPLOYMENT') {
        return <MacroSeriesGroupView group={activeItemCode} theme={theme} refreshKey={refreshKey} />;
      }
      if (activeItemCode === 'POLICY_RATES') {
        return (
          <PolicyRatesView
            startDate={startDate}
            endDate={endDate}
            theme={theme}
            refreshKey={refreshKey}
          />
        );
      }
      return (
        <MacroIndicatorView
          targetSymbol={targetSymbol || activeItemCode}
          itemCode={activeItemCode}
          startDate={startDate}
          endDate={endDate}
          periodType={periodType}
          onPeriodTypeChange={changePeriodType}
          theme={theme}
          refreshKey={refreshKey}
        />
      );
    }

    if (activeCategory === 'MARKET') {
      return (
        <MarketIndexView
          targetSymbol={targetSymbol || activeItemCode}
          itemCode={activeItemCode}
          startDate={startDate}
          endDate={endDate}
          periodType={periodType}
          onPeriodTypeChange={changePeriodType}
          theme={theme}
          refreshKey={refreshKey}
        />
      );
    }

    if (activeCategory === 'STOCK' || activeCategory === 'STOCK_US') {
      return (
        <StockCandleView
          activeCategory={activeCategory}
          activeItemCode={activeItemCode}
          targetSymbol={targetSymbol}
          startDate={startDate}
          endDate={endDate}
          periodType={periodType}
          onPeriodTypeChange={changePeriodType}
          theme={theme}
          onSelectStock={(cat, code, sym) => navigateTo(cat, code, sym)}
          refreshKey={refreshKey}
        />
      );
    }

    return null;
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col font-sans transition-colors selection:bg-[#0075de] selection:text-white">
      {/* 상단 Header */}
      <Header
        onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
        isMobileMenuOpen={isMobileMenuOpen}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenTemple={onOpenTemple}
      />

      {/* 메인 레이아웃 */}
      <div className="flex flex-1">
        {/* 좌측 사이드바 */}
        <Sidebar
          activeCategory={activeCategory}
          activeItemCode={activeItemCode}
          onSelectMenuItem={(cat, item, sym) => navigateTo(cat, item, sym)}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
          theme={theme}
          onToggleTheme={toggleTheme}
        />

        {/* 우측 메인 컨텐츠 */}
        {/* 모바일 하단 아일랜드(홈 약 68px, 지표 화면 약 116px + 홈 바 여백)에 마지막 콘텐츠가 가리지 않게 아래 여백을 그보다 크게 (TODO 035, 040) */}
        <main
          className={`flex-1 flex flex-col pt-3 sm:pt-5 lg:pt-6 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1.25rem,env(safe-area-inset-left))] sm:pr-[max(1.25rem,env(safe-area-inset-right))] lg:pl-[max(1.5rem,env(safe-area-inset-left))] lg:pr-[max(1.5rem,env(safe-area-inset-right))] overflow-y-auto lg:pb-6 ${
            activeCategory === 'HOME'
              ? 'pb-[calc(5.5rem+env(safe-area-inset-bottom))]'
              : 'pb-[calc(7.5rem+env(safe-area-inset-bottom))]'
          }`}
        >
          {activeCategory === 'HOME' && activeItemCode === 'SUMMARY' ? (
            // 전체 요약 (TODO 129)
            <div className="flex items-start justify-center w-full max-w-[1400px] mx-auto">
              <div className="flex-1 min-w-0 max-w-[1200px]">
                <ErrorBoundary>
                  <HomePage onNavigate={navigateTo} theme={theme} initialView="SUMMARY" />
                  <IndicatorDoc category="HOME" itemCode={activeItemCode} />
                </ErrorBoundary>
              </div>
            </div>
          ) : activeCategory === 'HOME' ? (
            <ErrorBoundary>
              <HomePage
                onNavigate={(cat, item, sym) => navigateTo(cat, item, sym)}
                theme={theme}
              />
              {/* 화면 설명 (TODO 061): 차트를 가리지 않게 내용 아래에 */}
              <div className="w-full max-w-[1400px] mx-auto">
                <IndicatorDoc category="HOME" itemCode={activeItemCode} />
              </div>
            </ErrorBoundary>
          ) : (
            <div className="flex items-start justify-center gap-2 lg:gap-3 w-full max-w-[1536px] mx-auto">
              {/* 좌측 이전 지표 이동 버튼 (PC): 자리만 차지하고, 버튼은 페이지 길이와 무관하게 화면 세로 중앙에 고정 */}
              <div className="hidden lg:block w-10 shrink-0">
                {hasPrev && prevItem ? (
                  <button
                    onClick={() => navigateTo(prevItem.categoryCode, prevItem.itemCode, prevItem.symbol)}
                    className="fixed top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-surface hover:bg-surface-soft border border-hairline text-ink hover:border-[#0075de] dark:hover:border-[#0075de] shadow-none transition-all duration-150 active:scale-95 flex items-center justify-center cursor-pointer"
                    title={`이전 지표: ${prevItem.title}`}
                  >
                    <ChevronLeft className="w-4 h-4 text-ink" />
                  </button>
                ) : null}
              </div>

              <div className="space-y-3 sm:space-y-4 flex-1 min-w-0">
                {/* 재미 화면(TODO 053)은 자체 입력이 있어 날짜 선택 줄을 숨김 */}
                {activeCategory !== 'FUN' && (
                <DateRangeControls
                  activeCategory={activeCategory}
                  activeItemCode={activeItemCode}
                  startDate={startDate}
                  endDate={endDate}
                  onStartDateChange={setStartDate}
                  onEndDateChange={setEndDate}
                  onQuickPeriodSelect={handleQuickPeriodSelect}
                  periodType={periodType}
                  onPeriodTypeChange={changePeriodType}
                  intradayDate={intradayDate}
                  onIntradayDateChange={setIntradayDate}
                  onRefresh={() => setRefreshKey((prev) => prev + 1)}
                />
                )}

                <ErrorBoundary>
                  {renderView()}
                  {/* 지표 설명 (TODO 061): 차트를 가리지 않게 화면 내용 아래에 */}
                  <IndicatorDoc category={activeCategory} itemCode={activeItemCode} menuTitle={currentItem?.title} />
                </ErrorBoundary>
              </div>

              {/* 우측 다음 지표 이동 버튼 (PC): 좌측과 동일하게 화면 세로 중앙 고정 */}
              <div className="hidden lg:block w-10 shrink-0">
                {hasNext && nextItem ? (
                  <button
                    onClick={() => navigateTo(nextItem.categoryCode, nextItem.itemCode, nextItem.symbol)}
                    className="fixed top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-surface hover:bg-surface-soft border border-hairline text-ink hover:border-[#0075de] dark:hover:border-[#0075de] shadow-none transition-all duration-150 active:scale-95 flex items-center justify-center cursor-pointer"
                    title={`다음 지표: ${nextItem.title}`}
                  >
                    <ChevronRight className="w-4 h-4 text-ink" />
                  </button>
                ) : null}
              </div>
            </div>
          )}

          {/* 모바일 하단 독 */}
          <MobileDock
            activeCategory={activeCategory}
            activeItemCode={activeItemCode}
            hasPrev={hasPrev}
            hasNext={hasNext}
            prevItem={prevItem}
            nextItem={nextItem}
            currentItem={currentItem}
            currentCategoryMeta={currentCategoryMeta}
            currentCategorySubItems={currentCategorySubItems}
            menuOrder={menuOrder}
            onSelectMenuItem={(cat, item, sym) => navigateTo(cat, item, sym)}
          />
        </main>
      </div>
      {/* 이어하기 링크·공지·투표 팝업 (TODO 056) */}
      <PopupHost />
    </div>
  );
}
