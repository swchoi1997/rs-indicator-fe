// HOME 진입점: 첫 페이지는 기존 선택 화면(HomeDashboard), 전체 요약은 HomeSummary
// (2026-11-26 새/기존 화면 비교 토글을 없애고 확정, HomeDashboard 의 옛 요약 분기는 TODO 018 에서 삭제)
import React from 'react';
import { HomeDashboard } from '../HomeDashboard';
import { HomeSummary } from './HomeSummary';
import { useHomeData } from './useHomeData';

type Nav = (categoryCode: string, itemCode: string, symbol?: string) => void;

interface HomePageProps {
  onNavigate: Nav;
  theme?: 'light' | 'dark';
  initialView?: 'CHOICE' | 'SUMMARY';
}

// 전체 요약은 들어왔을 때만 데이터를 불러옴 (첫 페이지는 HomeDashboard 가 자체 조회)
const Summary: React.FC<{ onNavigate: Nav }> = ({ onNavigate }) => {
  const { data, refreshing, lastRefreshedAt, reload } = useHomeData();
  return <HomeSummary data={data} refreshing={refreshing} lastRefreshedAt={lastRefreshedAt} onRefresh={reload} onNavigate={onNavigate} />;
};

export const HomePage: React.FC<HomePageProps> = ({ onNavigate, theme, initialView = 'CHOICE' }) =>
  initialView === 'SUMMARY' ? (
    <Summary onNavigate={onNavigate} />
  ) : (
    <HomeDashboard onNavigate={onNavigate} theme={theme} />
  );
