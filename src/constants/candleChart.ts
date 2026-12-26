import type { ThemeMode } from '../types';

type ThemeColor = Record<ThemeMode, string>;

// 캔들 차트 선 색 (TODO 124). 상승 빨강·하락 파랑과 헷갈리지 않는 색만 쓰고, 색약에서도 이웃 선끼리 구분되는 순서
export const MA_LINES: { period: number; color: ThemeColor }[] = [
  { period: 5, color: { light: '#6d4aff', dark: '#9b85ff' } },
  { period: 20, color: { light: '#0b8f73', dark: '#1fa588' } },
  { period: 60, color: { light: '#d97706', dark: '#d98a1f' } },
  { period: 120, color: { light: '#c2388f', dark: '#d95cb0' } },
  { period: 200, color: { light: '#7d7873', dark: '#9a9a9a' } },
];

export const CANDLE_UP: ThemeColor = { light: '#e5383b', dark: '#f0565a' };
export const CANDLE_DOWN: ThemeColor = { light: '#2f6fed', dark: '#4d8dff' };
// 볼린저 밴드: 이동평균선과 겹치지 않는 하늘색 점선
export const BOLLINGER_LINE: ThemeColor = { light: '#0e7490', dark: '#67c5d9' };
export const CLOUD_OPACITY = 0.13;
