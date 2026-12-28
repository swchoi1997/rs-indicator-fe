// 사이트의 두 큰 화면 (TODO 133): 공개 주식 기도원과 비밀번호가 필요한 지표 화면
// 둘 사이 이동과 뒤로 가기는 모두 여기서 주소를 보고 정하므로, 지표 화면은 항상 SiteGate 를 지난다
// 지표 화면 코드(App)는 로그인한 뒤에만 불러온다
import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { TEMPLE_PATH, isIndexable, siteScreenOf } from '../utils/siteRoute';
import { buildRoutePath, type RouteNav } from '../utils/routePath';
import { setRobots } from '../utils/documentMeta';
import { ErrorBoundary } from './common/ErrorBoundary';
import { LoadingSpinner } from './common/LoadingSpinner';
import { SiteGate } from './private/SiteGate';
import { TempleApp } from './TempleApp';

const App = lazy(() => import('../App'));

const readScreen = () => siteScreenOf(window.location.pathname, window.location.search);

export function SiteRoot() {
  const [screen, setScreen] = useState(readScreen);

  const sync = useCallback(() => {
    const { pathname, search } = window.location;
    setRobots(isIndexable(pathname, search) ? null : 'noindex');
    setScreen(readScreen());
  }, []);

  useEffect(() => {
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, [sync]);

  const go = useCallback(
    (path: string) => {
      window.history.pushState(null, '', path);
      sync();
      window.scrollTo({ top: 0 });
    },
    [sync]
  );
  const openTemple = useCallback(() => go(TEMPLE_PATH), [go]);
  const openIndicator = useCallback((nav: RouteNav) => go(buildRoutePath(nav)), [go]);

  if (screen !== 'INDICATOR') return <TempleApp onOpenIndicator={openIndicator} />;
  return (
    <SiteGate>
      {/* 화면 묶음을 못 받으면(연결 끊김, 새 배포로 옛 파일이 없어짐) 빈 화면 대신 새로고침 안내 */}
      <ErrorBoundary>
        <Suspense fallback={<LoadingSpinner message="지표 화면을 불러오는 중입니다..." />}>
          <App onOpenTemple={openTemple} />
        </Suspense>
      </ErrorBoundary>
    </SiteGate>
  );
}
