// 비밀번호 로그인 화면: 관리자(AdminLogin)와 지표 화면(SiteGate, TODO 133)이 같이 씀
import React, { useState } from 'react';
import { Lock, Moon, Sun } from 'lucide-react';
import { twMerge } from 'tailwind-merge';
import { getApiErrorMessage } from '../../api/client';
import type { ThemeMode } from '../../types';
import { BTN_PRIMARY } from './buttonStyles';

interface PasswordLoginFormProps {
  title: string;
  description: string;
  /** 위에 보일 안내 (예: 로그인이 풀림) */
  notice: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  /** 성공하면 화면을 바꾸는 것까지 맡음. 실패는 throw */
  onSubmit: (password: string) => Promise<void>;
  /** 서버가 이유를 알려 주지 않았을 때 (연결 실패 등) */
  failMessage: string;
}

export const PasswordLoginForm: React.FC<PasswordLoginFormProps> = ({
  title,
  description,
  notice,
  theme,
  onToggleTheme,
  onSubmit,
  failMessage,
}) => {
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(password);
    } catch (err) {
      console.error('로그인 실패:', err);
      setError(getApiErrorMessage(err, failMessage));
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink font-sans flex items-center justify-center px-4">
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? '밝은 테마로' : '어두운 테마로'}
        className="fixed top-3 right-3 w-10 h-10 flex items-center justify-center rounded-pill text-muted hover:text-ink hover:bg-surface-soft cursor-pointer"
      >
        {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-surface border border-hairline rounded-panel shadow-flat p-6 space-y-4"
      >
        <div className="space-y-1">
          <div className="w-10 h-10 rounded-pill bg-surface-soft flex items-center justify-center mb-3">
            <Lock className="w-4 h-4 text-muted" />
          </div>
          <h1 className="font-display text-lg font-semibold tracking-tight">{title}</h1>
          <p className="text-xs text-muted">{description}</p>
        </div>

        {notice && (
          <p className="text-xs rounded-md bg-surface-soft border border-hairline px-3 py-2 text-muted">{notice}</p>
        )}

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-muted">비밀번호</span>
          <input
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full h-11 px-3 rounded-input border border-hairline bg-canvas text-ink text-base sm:text-sm outline-none focus:border-ink"
          />
        </label>

        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <button type="submit" disabled={!password || submitting} className={twMerge(BTN_PRIMARY, 'w-full h-11 sm:h-11')}>
          {submitting ? '확인 중...' : '로그인'}
        </button>
      </form>
    </div>
  );
};
