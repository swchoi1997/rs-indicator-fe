// 주요국 기준금리: 금리차 3개(위) + 나라별 한 줄(이름 · 금리 · 크기만큼 막대 · 결정일), 높은 금리 순
// 모든 줄이 같은 화면(기준금리 비교)으로 가므로 표 전체가 버튼 하나 (모바일에서 줄 간격이 벌어지지 않게)
import React from 'react';
import { POLICY_RATE_COUNTRIES } from '../../constants/policyRates';
import type { PolicyRatesResponse } from '../../api/types';
import { policySpreads, rateRows } from './homeModel';
import { PRESSABLE } from './homeUi';

const decisionDate = (date: string | undefined) => (date && date.length >= 8 ? `${date.slice(4, 6)}.${date.slice(6, 8)}` : '-');
const spreadText = (v: number | null) => (v === null ? '-' : `${v > 0 ? '+' : ''}${v.toFixed(2)}`);

const Spread: React.FC<{ label: string; value: number | null; warn?: boolean; note?: string }> = ({ label, value, warn, note }) => (
  <span className="min-w-0">
    <span className="block text-[10px] text-muted truncate">{label}</span>
    <span className={`block text-xs font-semibold num truncate ${warn ? 'text-red-600 dark:text-red-400' : 'text-ink'}`}>
      {spreadText(value)}
      <span className="text-[10px] font-normal">%p{note ? ` ${note}` : ''}</span>
    </span>
  </span>
);

export const RateTable: React.FC<{ rates: PolicyRatesResponse; onOpen: () => void }> = ({ rates, onOpen }) => {
  const latest = rates.latest_rates ?? {};
  const rows = rateRows(POLICY_RATE_COUNTRIES.map((c) => ({ item: c, value: latest[c.code]?.value })));
  const values: Record<string, number | undefined> = {};
  Object.entries(latest).forEach(([k, v]) => {
    values[k] = v?.value;
  });
  const spreads = policySpreads(values);
  const krInverted = spreads.krUs !== null && spreads.krUs < 0;

  if (rows.length === 0) return <p className="text-sm text-muted">데이터가 없습니다.</p>;

  return (
    <button type="button" onClick={onOpen} title="기준금리·금리차 비교 보기" className={`w-full -mx-1 px-1 py-1 rounded-md space-y-2 hover:bg-surface-soft ${PRESSABLE}`}>
      <span className="grid grid-cols-3 gap-2 pb-2 border-b border-hairline-soft">
        <Spread label="한·미 금리차" value={spreads.krUs} warn={krInverted} note={krInverted ? '역전' : undefined} />
        <Spread label="미·일" value={spreads.usJp} />
        <Spread label="미·유럽" value={spreads.usEu} />
      </span>
      <span className="block space-y-1">
        {rows.map(({ item: country, value, ratio }) => {
          const isKr = country.code === 'RATE_KR';
          return (
            <span key={country.code} className="grid grid-cols-[4.75rem_3.25rem_minmax(0,1fr)_2.5rem] items-center gap-2">
              <span className={`text-xs truncate text-ink ${isKr ? 'font-semibold' : ''}`}>
                {country.shortName} <span className="text-[10px] text-muted">{country.bank}</span>
              </span>
              <span className={`text-xs text-right num text-ink ${isKr ? 'font-bold' : 'font-semibold'}`}>{value.toFixed(2)}%</span>
              <span aria-hidden className="h-1.5 rounded-pill bg-surface-soft overflow-hidden">
                <span className={`block h-full rounded-pill ${isKr ? 'bg-ink' : 'bg-ink/35'}`} style={{ width: `${ratio * 100}%` }} />
              </span>
              <span className="text-[10px] text-muted num text-right">{decisionDate(latest[country.code]?.date)}</span>
            </span>
          );
        })}
      </span>
    </button>
  );
};
