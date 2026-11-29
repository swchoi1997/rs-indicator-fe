import React, { useState } from 'react';
import { Lock, Moon, Sun } from 'lucide-react';
import { twMerge } from 'tailwind-merge';
import { adminLogin, getApiErrorMessage } from '../../api/client';
import type { ThemeMode } from '../../types';
import { BTN_PRIMARY } from './adminStyles';

interface AdminLoginProps {
  onLoggedIn: (token: string) => void;
  notice: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onLoggedIn, notice, theme, onToggleTheme }) => {
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const { token } = await adminLogin(password);
      onLoggedIn(token);
    } catch (err) {
      console.error('관리자 로그인 실패:', err);
      setError(getApiErrorMessage(err, '로그인하지 못했습니다.'));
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
          <h1 className="font-display text-lg font-semibold tracking-tight">관리자 로그인</h1>
          <p className="text-xs text-muted">지표추적자 관리자 페이지입니다.</p>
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
