// 외국인 하루 순매수 최근 20일 막대 (TODO 125): 산 날 빨강, 판 날 파랑
import React from 'react';
import { formatFlow, koreanDate, type DatedValue } from './homeModel';
import { toneClass } from './homeUi';
import { useCrosshair } from './chartUtils';

export const NetBars: React.FC<{ items: DatedValue[]; note: string; height: number }> = ({ items, note, height }) => {
  const { active, handlers } = useCrosshair<HTMLDivElement>((x, width) => Math.max(0, Math.min(items.length - 1, Math.floor((x / width) * items.length))));
  const values = items.map((i) => i.value);
  const max = Math.max(0, ...values);
  const unit = height / (max - Math.min(0, ...values) || 1);
  const at = active === null ? undefined : items[active];

  return (
    <div>
      <p className="text-[13px] text-muted num mb-2 sm:mb-3">
        {at ? (
          <>
            {koreanDate(at.date)} <span className={`font-semibold ${toneClass(at.value)}`}>{formatFlow(at.value)}</span>
          </>
        ) : (
          note
        )}
      </p>
      <div role="img" aria-label="외국인 최근 20일 하루 순매수" className="flex gap-0.5 touch-pan-y" style={{ height }} {...handlers}>
        {items.map((i, k) => (
          <span key={i.date} className={`relative flex-1 ${at && active !== k ? 'opacity-50' : ''}`}>
            <span
              className={`absolute inset-x-0 rounded-xs ${i.value >= 0 ? 'bg-red-600 dark:bg-red-400' : 'bg-blue-600 dark:bg-blue-400'}`}
              style={{ top: (max - Math.max(0, i.value)) * unit, height: Math.max(1, Math.abs(i.value) * unit) }}
            />
          </span>
        ))}
      </div>
      <div className="flex justify-between text-xs text-muted num mt-1.5">
        <span>{koreanDate(items[0].date)}</span>
        <span>{koreanDate(items[items.length - 1].date)}</span>
      </div>
    </div>
  );
};
