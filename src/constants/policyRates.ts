export interface PolicyRateCountry {
  code: string;
  name: string;
  shortName: string;
  isoCode: string;
  flag: string;
  bank: string;
  color: string;
  textCol: string;
  borderActive: string;
  hoverBorder: string;
  // 기준금리 비교 차트 선 스타일 (dataviz 검증: 4개국은 색, 영국·중국은 회색 + 선 모양으로 구분)
  lineLight: string;
  lineDark: string;
  dash?: string;
}

export const POLICY_RATE_COUNTRIES: PolicyRateCountry[] = [
  {
    code: 'RATE_US',
    name: '미국 (FED)',
    shortName: '미국',
    isoCode: 'US',
    flag: '',
    bank: 'FED',
    color: '#2563EB', // Blue-600 benchmark
    textCol: 'text-blue-500',
    borderActive: 'border-blue-500 bg-blue-500/10 text-blue-400',
    hoverBorder: 'hover:border-blue-500/40',
    lineLight: '#2a78d6',
    lineDark: '#3987e5',
  },
  {
    code: 'RATE_KR',
    name: '한국 (BOK)',
    shortName: '한국',
    isoCode: 'KR',
    flag: '',
    bank: 'BOK',
    color: '#E11D48', // Rose-600 domestic benchmark
    textCol: 'text-rose-500',
    borderActive: 'border-rose-500 bg-rose-500/10 text-rose-400',
    hoverBorder: 'hover:border-rose-500/40',
    lineLight: '#e34948',
    lineDark: '#e34948',
  },
  {
    code: 'RATE_JP',
    name: '일본 (BOJ)',
    shortName: '일본',
    isoCode: 'JP',
    flag: '',
    bank: 'BOJ',
    color: '#64748B', // Slate-500 neutral step
    textCol: 'text-slate-400',
    borderActive: 'border-slate-500 bg-slate-500/10 text-slate-300',
    hoverBorder: 'hover:border-slate-500/40',
    lineLight: '#1baf7a',
    lineDark: '#199e70',
  },
  {
    code: 'RATE_EU',
    name: '유로존 (ECB)',
    shortName: '유로존',
    isoCode: 'EU',
    flag: '',
    bank: 'ECB',
    color: '#475569', // Slate-600 neutral step
    textCol: 'text-slate-400',
    borderActive: 'border-slate-600 bg-slate-600/10 text-slate-300',
    hoverBorder: 'hover:border-slate-500/40',
    lineLight: '#eda100',
    lineDark: '#c98500',
  },
  {
    code: 'RATE_GB',
    name: '영국 (BOE)',
    shortName: '영국',
    isoCode: 'GB',
    flag: '',
    bank: 'BOE',
    color: '#94A3B8', // Slate-400 neutral step
    textCol: 'text-slate-400',
    borderActive: 'border-slate-400 bg-slate-400/10 text-slate-300',
    hoverBorder: 'hover:border-slate-500/40',
    lineLight: 'var(--text-muted)',
    lineDark: 'var(--text-muted)',
    dash: '6 3',
  },
  {
    code: 'RATE_CN',
    name: '중국 (PBOC)',
    shortName: '중국',
    isoCode: 'CN',
    flag: '',
    bank: 'PBOC',
    color: '#71717A', // Zinc-500 neutral step
    textCol: 'text-zinc-400',
    borderActive: 'border-zinc-500 bg-zinc-500/10 text-zinc-300',
    hoverBorder: 'hover:border-zinc-500/40',
    lineLight: 'var(--text-muted)',
    lineDark: 'var(--text-muted)',
    dash: '2 3',
  },
];

export const DEFAULT_SELECTED_RATE_COUNTRIES = [
  'RATE_US',
  'RATE_KR',
  'RATE_JP',
  'RATE_EU',
];
