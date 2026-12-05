import React, { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { getApiErrorMessage, isUnauthorizedError } from '../../api/client';

export type Feedback = { tone: 'info' | 'success' | 'error'; text: string } | null;

// 켜기·끄기 스위치 (모바일 터치 영역 40px 이상)
export const Toggle: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}> = ({ checked, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    title={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className="h-10 w-12 inline-flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
  >
    <span
      className={`relative w-9 h-5 rounded-pill transition-colors ${
        checked ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-hairline'
      }`}
    >
      <span
        className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${checked ? 'left-[18px]' : 'left-0.5'}`}
      />
    </span>
  </button>
);

export const FeedbackLine: React.FC<{ feedback: Feedback }> = ({ feedback }) => {
  if (!feedback) return null;
  const cls =
    feedback.tone === 'error'
      ? 'text-red-600 dark:text-red-400'
      : feedback.tone === 'success'
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-muted';
  return (
    <p role={feedback.tone === 'error' ? 'alert' : 'status'} className={`text-xs whitespace-pre-wrap break-words ${cls}`}>
      {feedback.text}
    </p>
  );
};

export const SectionCard: React.FC<{
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}> = ({ title, description, actions, children }) => (
  <section className="bg-surface border border-hairline rounded-panel shadow-flat overflow-hidden min-w-0">
    <div className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 border-b border-hairline">
      <div className="min-w-0">
        <h2 className="font-display text-sm font-semibold tracking-tight">{title}</h2>
        {description && <div className="text-[11px] text-muted mt-0.5">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1.5 shrink-0">{actions}</div>}
    </div>
    {children}
  </section>
);

export const StatusPill: React.FC<{ status: string | null | undefined }> = ({ status }) => {
  const map: Record<string, string> = {
    SUCCESS: 'text-emerald-700 dark:text-emerald-400 border-emerald-600/40',
    FAILED: 'text-red-600 dark:text-red-400 border-red-500/40',
    RUNNING: 'text-ink border-ink/40',
    PENDING: 'text-muted border-hairline',
  };
  const label: Record<string, string> = { SUCCESS: '성공', FAILED: '실패', RUNNING: '실행 중', PENDING: '대기' };
  if (!status) return <span className="text-[11px] text-subtle">기록 없음</span>;
  return (
    <span className={`inline-flex items-center h-5 px-2 rounded-pill border text-[11px] shrink-0 whitespace-nowrap ${map[status] ?? 'text-muted border-hairline'}`}>
      {label[status] ?? status}
    </span>
  );
};

export type ActionResult<T> = { ok: true; result: T } | { ok: false };

// 관리자 요청 공통 처리: 진행 중 키, 결과 메시지, 401이면 로그인 화면으로
export function useAdminAction(onUnauthorized: () => void) {
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const run = useCallback(
    async <T,>(
      key: string,
      fn: () => Promise<T>,
      success: string | ((result: T) => string) | null,
      fallback: string
    ): Promise<ActionResult<T>> => {
      setBusyKey(key);
      setFeedback(null);
      try {
        const result = await fn();
        if (mountedRef.current && success) {
          setFeedback({ tone: 'success', text: typeof success === 'function' ? success(result) : success });
        }
        return { ok: true, result };
      } catch (err) {
        if (isUnauthorizedError(err)) {
          onUnauthorized();
          return { ok: false };
        }
        console.error(fallback, err);
        if (mountedRef.current) setFeedback({ tone: 'error', text: getApiErrorMessage(err, fallback) });
        return { ok: false };
      } finally {
        if (mountedRef.current) setBusyKey(null);
      }
    },
    [onUnauthorized]
  );

  return { feedback, setFeedback, busyKey, run };
}

// 목록 조회 공통: 로딩·오류·다시 불러오기 (deps가 바뀌거나 reload 하면 다시 조회, 지난 응답은 버림)
export function useAdminList<T>(fetcher: () => Promise<T>, onUnauthorized: () => void, fallback: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetcher()
      .then((rows) => {
        if (cancelled) return;
        setData(rows);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isUnauthorizedError(err)) {
          onUnauthorized();
          return;
        }
        console.error(fallback, err);
        setError(getApiErrorMessage(err, fallback));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetcher, onUnauthorized, fallback, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  return { data, setData, error, loading, reload };
}
