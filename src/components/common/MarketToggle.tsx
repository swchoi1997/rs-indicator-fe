import React from 'react';

export type MarketCode = 'KOSPI' | 'KOSDAQ';

interface PillSwitchProps<T extends string> {
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}

/** 알약 모양 스위처 (하나만 고름) */
export const PillSwitch = <T extends string>({ options, value, onChange, label, className = 'h-9 sm:h-8' }: PillSwitchProps<T>) => (
  <div role="group" aria-label={label} className={`${className} flex bg-surface-soft p-0.5 rounded-pill border border-hairline`}>
    {options.map(([code, text]) => (
      <button
        key={code}
        type="button"
        onClick={() => onChange(code)}
        aria-pressed={value === code}
        className={`h-full px-3 rounded-pill text-xs font-medium transition-colors cursor-pointer ${
          value === code ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'
        }`}
      >
        {text}
      </button>
    ))}
  </div>
);

const MARKETS = [
  ['KOSPI', 'KOSPI'],
  ['KOSDAQ', 'KOSDAQ'],
] as const;

interface MarketToggleProps {
  value: MarketCode;
  onChange: (market: MarketCode) => void;
}

// 수급 페이지 공통 코스피 / 코스닥 알약 스위처
export const MarketToggle: React.FC<MarketToggleProps> = (props) => <PillSwitch label="시장" options={MARKETS} {...props} />;
