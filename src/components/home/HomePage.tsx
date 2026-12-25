// HOME 진입점: 첫 페이지는 기존 선택 화면(HomeDashboard), 전체 요약은 HomeSummary
// (2026-11-26 새/기존 화면 비교 토글을 없애고 확정, HomeDashboard 의 옛 요약 분기는 TODO 018 에서 삭제)
import React from 'react';
import { HomeDashboard } from '../HomeDashboard';
import { HomeSummary } from './HomeSummary';

type Nav = (categoryCode: string, itemCode: string, symbol?: string) => void;

interface HomePageProps {
  onNavigate: Nav;
  theme?: 'light' | 'dark';
  initialView?: 'CHOICE' | 'SUMMARY';
}

export const HomePage: React.FC<HomePageProps> = ({ onNavigate, theme, initialView = 'CHOICE' }) =>
  initialView === 'SUMMARY' ? (
    <HomeSummary onNavigate={onNavigate} />
  ) : (
    <HomeDashboard onNavigate={onNavigate} theme={theme} />
  );
