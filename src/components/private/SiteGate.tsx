// 지표 화면 잠금 (TODO 133): 로그인했는지 서버에 묻고, 아니면 비밀번호 화면만 보인다. 주소는 그대로 두어 로그인하면 그 화면이 열린다
// 로그인 토큰은 HttpOnly 쿠키라 이 코드는 읽지 못하고, 로그인 여부만 GET /session 으로 안다
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { getSiteSession, setSiteUnauthorizedHandler, siteLogin } from '../../api/client';
import { useTheme } from '../../hooks/useTheme';
import { LOCKED_META } from '../../seo/routeMeta';
import { applyDocumentMeta } from '../../utils/documentMeta';
import { BTN_SECONDARY } from '../common/buttonStyles';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { PasswordLoginForm } from '../common/PasswordLoginForm';

type GateState = 'checking' | 'login' | 'unreachable' | 'open';

const LoginScreen: React.FC<{ notice: string | null; onLoggedIn: () => void }> = ({ notice, onLoggedIn }) => {
  const { theme, toggleTheme } = useTheme();
  return (
    <PasswordLoginForm
      title="로그인"
      description="지표 화면은 비밀번호가 필요합니다."
      notice={notice}
      theme={theme}
      onToggleTheme={toggleTheme}
      failMessage="서버에 연결하지 못했습니다. 잠시 뒤 다시 시도하세요."
      onSubmit={async (password) => {
        await siteLogin(password);
        onLoggedIn();
      }}
    />
  );
};

export const SiteGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<GateState>('checking');
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const recheckingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    getSiteSession(controller.signal)
      .then((session) => {
        if (!controller.signal.aborted) setState(session.logged_in ? 'open' : 'login');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        console.error('로그인 상태를 확인하지 못했습니다:', err);
        setState('unreachable');
      });
    return () => controller.abort();
  }, [attempt]);

  // 화면을 보는 중에 로그인이 풀림 (30일 지남 등). 투표의 "닉네임 없음"도 401 이라 로그인 상태를 다시 물어 확인한다
  useEffect(() => {
    if (state !== 'open') return;
    let cancelled = false;
    setSiteUnauthorizedHandler(() => {
      if (recheckingRef.current) return;
      recheckingRef.current = true;
      getSiteSession()
        .then((session) => {
          if (cancelled || session.logged_in) return;
          setNotice('로그인이 풀렸습니다. 다시 로그인하세요.');
          setState('login');
        })
        .catch((err: unknown) => console.error('로그인 상태를 확인하지 못했습니다:', err))
        .finally(() => {
          recheckingRef.current = false;
        });
    });
    return () => {
      cancelled = true;
      setSiteUnauthorizedHandler(null);
    };
  }, [state]);

  // 열리면 지표 화면(useDocumentMeta)이 자기 제목으로 바꿈
  useEffect(() => {
    if (state === 'login' || state === 'unreachable') applyDocumentMeta(LOCKED_META, window.location.pathname);
  }, [state]);

  const handleLoggedIn = useCallback(() => {
    setNotice(null);
    setState('open');
  }, []);

  if (state === 'open') return <>{children}</>;
  if (state === 'login') return <LoginScreen notice={notice} onLoggedIn={handleLoggedIn} />;
  return (
    <div className="min-h-screen bg-canvas text-ink font-sans flex items-center justify-center px-4">
      {state === 'checking' ? (
        <LoadingSpinner message="로그인 상태를 확인하는 중입니다..." />
      ) : (
        <div role="alert" className="text-center space-y-4">
          <p className="text-sm text-muted">서버에 연결하지 못했습니다. 잠시 뒤 다시 시도하세요.</p>
          <button
            type="button"
            className={BTN_SECONDARY}
            onClick={() => {
              setState('checking');
              setAttempt((n) => n + 1);
            }}
          >
            <RefreshCw className="w-4 h-4" />
            다시 시도
          </button>
        </div>
      )}
    </div>
  );
};
