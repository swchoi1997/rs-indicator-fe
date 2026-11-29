// 관심 종목 바로가기 칩 (국내 STOCK, 미국 STOCK_US). 목록이 비면 기존 화면과 같은 예시 종목
import React from 'react';
import type { TrackedStock } from '../../api/types';
import { SAMPLE_DOMESTIC, SAMPLE_US, US_MARKETS } from './homeModel';
import { FOCUS } from './homeUi';

type Nav = (categoryCode: string, itemCode: string, symbol?: string) => void;

export const splitStocks = (stocks: TrackedStock[]) => {
  const isUs = (s: TrackedStock) => US_MARKETS.includes((s.market || '').toUpperCase());
  const domestic = stocks.filter((s) => !isUs(s)).map((s) => ({ code: s.stock_code, name: s.stock_name }));
  const us = stocks.filter(isUs).map((s) => ({ code: s.stock_code, name: s.stock_name }));
  return { domestic: domestic.length > 0 ? domestic : SAMPLE_DOMESTIC, us: us.length > 0 ? us : SAMPLE_US };
};

const Chip: React.FC<{ name: string; code: string; onClick: () => void; compact: boolean }> = ({ name, code, onClick, compact }) => (
  <button
    type="button"
    onClick={onClick}
    className={`h-11 ${compact ? 'sm:h-8 px-3 text-xs' : 'sm:h-9 px-3.5 text-sm'} rounded-pill border border-hairline bg-surface hover:border-ink/40 hover:bg-surface-soft text-ink inline-flex items-center gap-1.5 cursor-pointer ${FOCUS}`}
  >
    {name}
    <span className="text-xs text-muted num">{code}</span>
  </button>
);

// compact: 전체 요약 맨 아래 한 줄 (국내·미국 이름을 칩 앞에 붙임)
export const StockChips: React.FC<{ stocks: TrackedStock[]; onNavigate: Nav; compact?: boolean }> = ({ stocks, onNavigate, compact = false }) => {
  const { domestic, us } = splitStocks(stocks);
  return (
    <div className={`grid sm:grid-cols-2 ${compact ? 'gap-3' : 'gap-4'}`}>
      {(
        [
          ['국내', domestic, 'STOCK'],
          ['미국', us, 'STOCK_US'],
        ] as const
      ).map(([label, list, category]) => (
        <div key={label} className={compact ? 'flex flex-wrap items-center gap-1.5' : 'space-y-2'}>
          <h3 className={`${compact ? 'text-xs mr-1' : 'text-sm'} text-muted`}>{label}</h3>
          <div className={`flex flex-wrap ${compact ? 'gap-1.5' : 'gap-2'}`}>
            {list.map((s) => (
              <Chip key={s.code} name={s.name} code={s.code} compact={compact} onClick={() => onNavigate(category, s.code, s.code)} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
