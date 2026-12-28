import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BarChart3, Database, LayoutList, LogOut, Megaphone, Moon, Settings2, Sparkles, Sun, Vote } from 'lucide-react';
import { adminMe, isUnauthorizedError, setAdminToken } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { AdminLogin } from './AdminLogin';
import { CustomIndicatorAdmin } from './CustomIndicatorAdmin';
import { MenuAdmin } from './MenuAdmin';
import { NoticeAdmin } from './NoticeAdmin';
import { VoteScheduleAdmin } from './VoteScheduleAdmin';
import { TempleFeatureAdmin } from './TempleFeatureAdmin';
import { CollectionAdmin } from './collection/CollectionAdmin';
import { VisitorStatsAdmin } from './stats/VisitorStatsAdmin';
import { resolveAdminHash, type CollectionTab } from './adminHash';

const TOKEN_KEY = 'rs_admin_token';

// 토큰은 탭을 닫으면 사라지도록 sessionStorage에 보관 (만료 12시간은 서버가 검사)
const readStoredToken = (): string | null => {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

const writeStoredToken = (token: string | null) => {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch (err) {
    console.error('관리자 토큰 저장 실패:', err);
  }
};

type AuthStatus = 'checking' | 'signedOut' | 'signedIn';

const NAV_ITEMS = [
  { key: 'stats', label: '방문 통계', icon: BarChart3 },
  { key: 'custom', label: '사용자 지표', icon: Sparkles },
  { key: 'menu', label: '메뉴 편집', icon: LayoutList },
  { key: 'collect', label: '데이터 수집', icon: Database },
  { key: 'notice', label: '공지', icon: Megaphone },
  { key: 'vote', label: '투표', icon: Vote },
] as const;

type SectionKey = (typeof NAV_ITEMS)[number]['key'];

// 새로고침해도 보던 화면 유지 (#menu, #collect). #section/key 면 그 화면의 해당 줄로 이동
// 예전 '수집 대상'(#targets/...)·'배치 관리'(#batch/...) 링크도 '데이터 수집'으로 이어짐 (adminHash.ts)
const readHash = () => resolveAdminHash(window.location.hash);

export default function AdminApp() {
  const { theme, toggleTheme } = useTheme();
  const [status, setStatus] = useState<AuthStatus>(() => (readStoredToken() ? 'checking' : 'signedOut'));
  const [notice, setNotice] = useState<string | null>(null);
  const [section, setSection] = useState<SectionKey>(() => readHash().section);
  const [focusKey, setFocusKey] = useState<string | null>(() => readHash().focus);
  const [collectTab, setCollectTab] = useState<CollectionTab>(() => readHash().tab);

  useEffect(() => {
    const onHash = () => {
      const next = readHash();
      setSection(next.section);
      setFocusKey(next.focus);
      setCollectTab(next.tab);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // 모바일 가로 메뉴에서 선택한 항목이 화면 밖에 있으면 보이게 (메뉴 줄 안에서만 가로 스크롤)
  useEffect(() => {
    if (status !== 'signedIn') return;
    const el = document.querySelector<HTMLElement>(`nav [data-section="${section}"]`);
    const list = el?.closest('ul');
    if (!el || !list || list.scrollWidth <= list.clientWidth) return;
    const left = el.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft || left + el.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollTo({ left: Math.max(0, left - 8), behavior: 'smooth' });
    }
  }, [section, status]);

  const selectSection = (key: SectionKey) => {
    setSection(key);
    setFocusKey(null);
    setCollectTab('status');
    try {
      window.history.replaceState(null, '', key === 'custom' ? window.location.pathname : `#${key}`);
    } catch (err) {
      console.error('주소 갱신 실패:', err);
    }
  };

  // 저장된 토큰이 아직 유효한지 확인
  useEffect(() => {
    const token = readStoredToken();
    if (!token) return;
    let cancelled = false;
    setAdminToken(token);
    adminMe()
      .then(() => {
        if (!cancelled) setStatus('signedIn');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (!isUnauthorizedError(err)) console.error('관리자 토큰 확인 실패:', err);
        setAdminToken(null);
        writeStoredToken(null);
        setStatus('signedOut');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLoggedIn = useCallback((token: string) => {
    setAdminToken(token);
    writeStoredToken(token);
    setNotice(null);
    setStatus('signedIn');
  }, []);

  const signOut = useCallback((message: string | null) => {
    setAdminToken(null);
    writeStoredToken(null);
    setNotice(message);
    setStatus('signedOut');
  }, []);

  const handleUnauthorized = useCallback(() => signOut('로그인이 만료되었습니다. 다시 로그인하세요.'), [signOut]);

  if (status === 'checking') {
    return (
      <div className="min-h-screen bg-canvas">
        <LoadingSpinner message="로그인 상태를 확인하는 중입니다..." />
      </div>
    );
  }

  if (status === 'signedOut') {
    return <AdminLogin onLoggedIn={handleLoggedIn} notice={notice} theme={theme} onToggleTheme={toggleTheme} />;
  }

  return (
    <div className="min-h-screen bg-canvas text-ink font-sans flex flex-col">
      <header className="sticky top-0 z-30 h-14 px-3 sm:px-5 flex items-center justify-between gap-2 bg-surface border-b border-hairline">
        <div className="flex items-center gap-2 min-w-0">
          <Settings2 className="w-4 h-4 text-muted shrink-0" />
          <span className="font-display font-semibold tracking-tight truncate">지표추적자 관리자</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <a
            href="/home"
            className="h-10 sm:h-9 px-3 flex items-center gap-1.5 rounded-pill text-sm text-muted hover:text-ink hover:bg-surface-soft"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">대시보드</span>
          </a>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? '밝은 테마로' : '어두운 테마로'}
            className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-pill text-muted hover:text-ink hover:bg-surface-soft cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => signOut(null)}
            className="h-10 sm:h-9 px-3 flex items-center gap-1.5 rounded-pill text-sm text-muted hover:text-ink hover:bg-surface-soft cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">로그아웃</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row w-full max-w-[1536px] mx-auto">
        {/* 관리 메뉴: PC는 왼쪽 세로, 모바일은 위쪽 가로 스크롤 */}
        <nav className="lg:w-52 shrink-0 border-b lg:border-b-0 lg:border-r border-hairline bg-surface lg:bg-transparent">
          <ul className="flex lg:flex-col gap-1 p-2 lg:p-3 overflow-x-auto [scrollbar-width:none]">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.key;
              return (
                <li key={item.key} className="shrink-0">
                  <button
                    type="button"
                    data-section={item.key}
                    onClick={() => selectSection(item.key)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full h-10 px-3 flex items-center gap-2 rounded-md text-sm whitespace-nowrap cursor-pointer ${
                      active ? 'bg-surface-soft text-ink font-medium' : 'text-muted hover:text-ink hover:bg-surface-soft'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <main className="flex-1 min-w-0 p-3 sm:p-5 lg:p-6">
          {section === 'stats' && <VisitorStatsAdmin theme={theme} onUnauthorized={handleUnauthorized} />}
          {section === 'custom' && <CustomIndicatorAdmin theme={theme} onUnauthorized={handleUnauthorized} />}
          {section === 'menu' && <MenuAdmin onUnauthorized={handleUnauthorized} focusKey={focusKey} />}
          {section === 'collect' && <CollectionAdmin onUnauthorized={handleUnauthorized} focusKey={focusKey} tab={collectTab} onTabChange={setCollectTab} />}
          {section === 'notice' && <NoticeAdmin onUnauthorized={handleUnauthorized} />}
          {section === 'vote' && (
            <div className="space-y-4">
              <TempleFeatureAdmin onUnauthorized={handleUnauthorized} />
              <VoteScheduleAdmin onUnauthorized={handleUnauthorized} />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
