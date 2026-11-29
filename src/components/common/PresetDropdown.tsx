import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface PresetOption {
  key: string;
  label: string;
}

interface PresetDropdownProps {
  options: PresetOption[];
  // 현재 선택된 옵션 key (어느 옵션에도 해당하지 않으면 null → '직접 설정')
  value: string | null;
  onSelect: (key: string) => void;
  prefix?: string;
  // 목록 정렬 기준 (오른쪽 끝에 놓일 때는 'right')
  align?: 'left' | 'right';
}

// 빠른 기간 선택 드롭다운 (수급 날짜 범위·기준금리 기간 공용)
export const PresetDropdown: React.FC<PresetDropdownProps> = ({
  options,
  value,
  onSelect,
  prefix = '기간',
  align = 'left',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  // 바깥 클릭·Esc로 닫기
  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setIsOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('touchstart', handleClick);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('touchstart', handleClick);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const selected = options.find((opt) => opt.key === value);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className="h-7 flex items-center gap-1.5 px-2.5 rounded-pill bg-surface border border-hairline text-xs text-ink hover:border-ink transition cursor-pointer"
      >
        <span className="text-muted">{prefix}</span>
        <span className="font-semibold">{selected ? selected.label : '직접 설정'}</span>
        <ChevronDown
          className={`w-3 h-3 text-muted transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className={`absolute top-full mt-1.5 z-50 min-w-[7rem] p-1 bg-surface border border-hairline rounded-input ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt) => {
            const isSelected = opt.key === value;
            return (
              <button
                key={opt.key}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onSelect(opt.key);
                  setIsOpen(false);
                }}
                className={`w-full h-8 flex items-center justify-between gap-3 px-2.5 rounded-input text-xs text-left hover:bg-surface-soft transition cursor-pointer ${
                  isSelected ? 'font-semibold text-ink' : 'text-muted'
                }`}
              >
                <span>{opt.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-ink" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
