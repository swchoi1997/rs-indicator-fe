// 오늘 주체별 순매수: 0을 가운데 둔 좌우 막대 (매수 오른쪽 빨강, 매도 왼쪽 파랑)
import React from 'react';
import { flowBars, formatCurrencyCompact } from './homeModel';
import { toneClass } from './homeUi';
import type { TodayFlow } from './useHomeData';

export const FlowBars: React.FC<{ flow: TodayFlow }> = ({ flow }) => {
  const bars = flowBars([
    { key: 'foreigner', label: '외국인', value: flow.foreigner },
    { key: 'institution', label: '기관', value: flow.institution },
    { key: 'individual', label: '개인', value: flow.individual },
    { key: 'pension', label: '연기금', value: flow.pension },
  ]);
  return (
    <ul className="space-y-2.5">
      {bars.map((b) => {
        const width = `${Math.abs(b.ratio) * 50}%`;
        return (
          <li key={b.key} className="grid grid-cols-[3.25rem_minmax(0,1fr)_5.75rem] sm:grid-cols-[3.5rem_minmax(0,1fr)_6.5rem] items-center gap-2 sm:gap-3">
            <span className="text-sm text-ink">{b.label}</span>
            <span aria-hidden className="relative h-5 rounded-sm bg-surface-soft">
              <span className="absolute left-1/2 top-0 bottom-0 w-px bg-hairline" />
              {b.ratio !== 0 && (
                <span
                  className={`absolute top-0.5 bottom-0.5 rounded-sm ${b.ratio > 0 ? 'left-1/2 bg-red-500 dark:bg-red-400' : 'right-1/2 bg-blue-500 dark:bg-blue-400'}`}
                  style={{ width }}
                />
              )}
            </span>
            <span className={`text-sm font-semibold num text-right truncate ${toneClass(b.value)}`}>{formatCurrencyCompact(b.value)}</span>
          </li>
        );
      })}
    </ul>
  );
};
