import React from 'react';

export type MarketCode = 'KOSPI' | 'KOSDAQ';

interface MarketToggleProps {
  value: MarketCode;
  onChange: (market: MarketCode) => void;
}

// 수급 페이지 공통 코스피 / 코스닥 알약 스위처
export const MarketToggle: React.FC<MarketToggleProps> = ({ value, onChange }) => (
  <div className="h-9 sm:h-8 flex bg-surface-soft p-0.5 rounded-pill border border-hairline">
    {(['KOSPI', 'KOSDAQ'] as const).map((code) => (
      <button
        key={code}
        type="button"
        onClick={() => onChange(code)}
        aria-pressed={value === code}
        className={`h-full px-3 rounded-pill text-xs font-medium transition-colors cursor-pointer ${
          value === code ? 'bg-primary text-on-primary' : 'text-muted hover:text-ink'
        }`}
      >
        {code}
      </button>
    ))}
  </div>
);
