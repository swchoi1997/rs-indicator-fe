export * from '../api/types';
export * from '../api/menu';
export type { BollingerBand, IchimokuItem } from '../utils/indicators';

export type PeriodType = 'D' | 'W' | 'M';
export type ThemeMode = 'dark' | 'light';

export interface FlatMenuItem {
  categoryCode: string;
  itemCode: string;
  symbol?: string;
  title: string;
}

export interface MacroCandleItem {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  value: number;
  volume?: number;
}

