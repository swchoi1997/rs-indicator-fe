import React from 'react';

export interface ToggleChipItem {
  key: string;
  label: string;
  color: string;
  isOn: boolean;
}

interface SubjectToggleChipsProps {
  items: ToggleChipItem[];
  onToggle: (key: string) => void;
}

// 수급 차트 공통 토글 칩 (색 점 + 이름, 클릭 시 해당 선 표시/숨김)
export const SubjectToggleChips: React.FC<SubjectToggleChipsProps> = ({ items, onToggle }) => (
  <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 min-w-0">
    {items.map((item) => (
      <button
        key={item.key}
        type="button"
        onClick={() => onToggle(item.key)}
        aria-pressed={item.isOn}
        title={`${item.label} ${item.isOn ? '숨기기' : '표시'}`}
        className={`h-9 sm:h-7 px-2 sm:px-2.5 flex items-center gap-1 sm:gap-1.5 rounded-pill border text-[11px] sm:text-xs font-medium whitespace-nowrap transition cursor-pointer ${
          item.isOn
            ? 'border-hairline text-ink bg-surface hover:border-ink'
            : 'border-hairline text-muted bg-surface-soft opacity-50 hover:opacity-80'
        }`}
      >
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
        {item.label}
      </button>
    ))}
  </div>
);
