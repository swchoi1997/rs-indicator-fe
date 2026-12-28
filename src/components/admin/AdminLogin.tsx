import React from 'react';
import { adminLogin } from '../../api/client';
import type { ThemeMode } from '../../types';
import { PasswordLoginForm } from '../common/PasswordLoginForm';

interface AdminLoginProps {
  onLoggedIn: (token: string) => void;
  notice: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({ onLoggedIn, ...rest }) => (
  <PasswordLoginForm
    {...rest}
    title="관리자 로그인"
    description="지표추적자 관리자 페이지입니다."
    failMessage="로그인하지 못했습니다."
    onSubmit={async (password) => {
      const { token } = await adminLogin(password);
      onLoggedIn(token);
    }}
  />
);
