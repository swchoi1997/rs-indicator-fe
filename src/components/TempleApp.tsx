// 공개 화면: 머리글 + 주식 기도원 (TODO 133). 지표 화면 코드와 로그인이 필요한 API 를 쓰지 않는다
import { Suspense, lazy, useEffect, useState } from 'react';
import { getSiteSession } from '../api/client';
import { TEMPLE_DOC } from '../content/templeDoc';
import { useTheme } from '../hooks/useTheme';
import { TEMPLE_META } from '../seo/routeMeta';
import { sendAnalyticsPing } from '../utils/analytics';
import { applyDocumentMeta } from '../utils/documentMeta';
import { TEMPLE_NAV, buildRoutePath, type RouteNav } from '../utils/routePath';
import { TEMPLE_PATH } from '../utils/siteRoute';
import { Header } from './Header';
import { AdSlot } from './ads/AdSlot';
import { ErrorBoundary } from './common/ErrorBoundary';
import { LoadingSpinner } from './common/LoadingSpinner';
import { DocPanel } from './content/DocPanel';
import { useNoticePopup } from './notice/useNoticePopup';

// three.js 가 이 묶음에만 들어가게 지연 로드 (TODO 065·066)
const TempleView = lazy(() => import('./fun/temple/TempleView'));

export function TempleApp({ onOpenIndicator }: { onOpenIndicator: (nav: RouteNav) => void }) {
  const { theme, toggleTheme } = useTheme();
  // 로그인한 사람에게만 지표 화면으로 가는 버튼을 보임. 모르면 안 보임
  const [loggedIn, setLoggedIn] = useState(false);
  const noticePopup = useNoticePopup();

  useEffect(() => {
    const controller = new AbortController();
    getSiteSession(controller.signal)
      .then((session) => {
        if (!controller.signal.aborted) setLoggedIn(session.logged_in);
      })
      .catch((err: unknown) => {
        // 기도원은 로그인과 상관없이 그대로 씀
        if (!controller.signal.aborted) console.error('로그인 상태를 확인하지 못했습니다:', err);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    // 예전 소개·가이드 주소, 모르는 주소는 첫 화면 주소로
    const { pathname } = window.location;
    if (pathname !== TEMPLE_PATH && pathname.replace(/\/+$/, '').toLowerCase() !== buildRoutePath(TEMPLE_NAV)) {
      window.history.replaceState(null, '', TEMPLE_PATH);
    }
    applyDocumentMeta(TEMPLE_META, TEMPLE_PATH);
    sendAnalyticsPing();
  }, []);

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col font-sans transition-colors selection:bg-[#0075de] selection:text-white">
      <Header theme={theme} onToggleTheme={toggleTheme} inTemple />
      <div className="flex flex-1">
        <main className="flex-1 flex flex-col pt-3 sm:pt-5 lg:pt-6 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1.25rem,env(safe-area-inset-left))] sm:pr-[max(1.25rem,env(safe-area-inset-right))] lg:pl-[max(1.5rem,env(safe-area-inset-left))] lg:pr-[max(1.5rem,env(safe-area-inset-right))] overflow-y-auto pb-[calc(1.25rem+env(safe-area-inset-bottom))] lg:pb-6">
          <div className="w-full min-w-0 max-w-[1536px] mx-auto space-y-3 sm:space-y-4">
            <ErrorBoundary>
              <Suspense fallback={<LoadingSpinner message="기도원을 불러오는 중입니다..." />}>
                <TempleView
                  theme={theme}
                  onNavigate={loggedIn ? (category, item, symbol) => onOpenIndicator({ category, item, symbol }) : undefined}
                />
              </Suspense>
              {/* 기도원 바로 아래 가로 광고 (TODO 134). 지표 화면에는 광고 없음. 오류가 나면 이 칸만 숨김 */}
              <ErrorBoundary fallback={<></>}>
                <AdSlot place="view" />
              </ErrorBoundary>
              <DocPanel doc={TEMPLE_DOC} />
            </ErrorBoundary>
          </div>
        </main>
      </div>
      {noticePopup}
    </div>
  );
}
