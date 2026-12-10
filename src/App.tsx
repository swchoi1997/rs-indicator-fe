import { Suspense, lazy, useState } from 'react';
import dayjs from 'dayjs';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTheme } from './hooks/useTheme';
import { useNavigation } from './hooks/useNavigation';
import { useMenuOrder } from './hooks/useMenuOrder';
import { useDocumentMeta } from './hooks/useDocumentMeta';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { HomePage } from './components/home/HomePage';
import { DateRangeControls } from './components/common/DateRangeControls';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AdSlot } from './components/ads/AdSlot';
import { IndicatorDoc } from './components/content/IndicatorDoc';
import { MobileDock } from './components/layout/MobileDock';
import { PopupHost } from './components/notice/PopupHost';
import { INVESTOR_CUM_ITEM_CODE, customCodeFromItem, isCustomMenuItem } from './constants/menu';

import { InvestorCumulativeView } from './components/views/InvestorCumulativeView';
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
// 주식 기도원 (TODO 065·066): 3D 멀티. three.js 가 이 화면 묶음에만 들어가게 지연 로드
const TempleView = lazy(() => import('./components/fun/temple/TempleView'));

export default function App() {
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
    navigateTo,
    handleQuickPeriodSelect,
    hasPrev,
    hasNext,
    prevItem,
    nextItem,
    currentItem,
    currentCategorySubItems,
    currentCategoryMeta,
  } = useNavigation(menuOrder);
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

    if (activeCategory === 'FUN' && activeItemCode === 'TEMPLE') {
      return (
        <Suspense fallback={<LoadingSpinner message="기도원을 불러오는 중입니다..." />}>
          <TempleView theme={theme} />
        </Suspense>
      );
    }

    if (activeCategory === 'INVESTOR') {
      if (activeItemCode === INVESTOR_CUM_ITEM_CODE) {
        return (
          <InvestorCumulativeView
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
            theme={theme}
            refreshKey={refreshKey}
            intradayDate={intradayDate}
            onIntradayDateChange={setIntradayDate}
          />
        );
      }
      if (activeItemCode === 'INVESTOR_NET') {
        return (
          <InvestorNetView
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
        onGoHome={() => navigateTo('HOME', 'HOME', 'HOME')}
        theme={theme}
        onToggleTheme={toggleTheme}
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
        {/* 모바일 하단 아일랜드(홈 약 68px, 지표 화면 약 116px + 홈 바 여백)에 마지막 콘텐츠(광고 칸 등)가 가리지 않게 아래 여백을 그보다 크게 (TODO 035, 040) */}
        <main
          className={`flex-1 flex flex-col p-3 sm:p-5 lg:p-6 overflow-y-auto lg:pb-6 ${
            activeCategory === 'HOME' ? 'pb-[calc(5.5rem+env(safe-area-inset-bottom))]' : 'pb-[calc(7.5rem+env(safe-area-inset-bottom))]'
          }`}
        >
          {activeCategory === 'HOME' ? (
            <ErrorBoundary>
              <HomePage
                onNavigate={(cat, item, sym) => navigateTo(cat, item, sym)}
                theme={theme}
                initialView={activeItemCode === 'SUMMARY' ? 'SUMMARY' : 'CHOICE'}
              />
              {/* 화면 설명 (TODO 061): 차트를 가리지 않게 내용 아래에 */}
              <div className="w-full max-w-[1400px] mx-auto">
                <IndicatorDoc category="HOME" itemCode={activeItemCode} />
              </div>
              {/* 홈 맨 아래 광고 (TODO 035). 오류가 나면 ErrorBoundary 가 함께 숨김 */}
              <AdSlot key={`home:${activeItemCode}`} place="home" />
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
                  {/* 지표 설명 (TODO 061): 차트를 가리지 않게 화면 내용 아래, 광고 앞에 */}
                  <IndicatorDoc category={activeCategory} itemCode={activeItemCode} menuTitle={currentItem?.title} />
                  {/* 지표 화면 아래 광고 (TODO 035): 화면을 바꾸면 key 가 바뀌어 새 광고 요청 */}
                  <AdSlot key={`view:${activeCategory}:${activeItemCode}:${targetSymbol}`} place="view" />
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
      {/* 공지 팝업 (TODO 056) */}
      <PopupHost />
    </div>
  );
}
