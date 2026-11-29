import React from 'react';
import type { PeriodType } from '../../types';

export interface PeriodOption {
  value: PeriodType;
  label: string;
}

interface PeriodSwitchProps {
  options: PeriodOption[];
  value: PeriodType;
  onChange: (val: PeriodType) => void;
}

// 차트 위 봉 주기(일/주/월봉) 알약 스위처
export const PeriodSwitch: React.FC<PeriodSwitchProps> = ({ options, value, onChange }) => (
  <div className="flex items-center bg-surface-soft p-0.5 rounded-pill border border-hairline shrink-0">
    {options.map((opt) => (
      <button
        key={opt.value}
        type="button"
        onClick={() => onChange(opt.value)}
        className={`h-6 px-2.5 rounded-pill text-xs font-medium transition-colors cursor-pointer ${
          value === opt.value ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'
        }`}
      >
        {opt.label}
      </button>
    ))}
  </div>
);
