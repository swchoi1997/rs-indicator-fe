import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';

interface SyncInfoButtonProps {
  // 수집 주기 문구 (getSyncBadgeText 결과)
  text: string;
  className?: string;
}

// 화면 가장자리와 말풍선 사이 최소 여백(px)
const VIEWPORT_GAP = 8;

// 수집 주기 안내 (i) 버튼 (TODO 042): 평소에는 작은 아이콘만, 누르면 말풍선으로 문구를 보여 줌.
// 문장 끝에 붙일 수 있게 inline 요소로 렌더링
export function SyncInfoButton({ text, className = '' }: SyncInfoButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [offsetX, setOffsetX] = useState(0);
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const popoverRef = useRef<HTMLSpanElement | null>(null);
  const popoverId = useId();

  // 말풍선이 화면 오른쪽 밖으로 나가면 왼쪽으로 당김 (왼쪽 여백은 지킴)
  useLayoutEffect(() => {
    if (!isOpen || !popoverRef.current) return;
    const rect = popoverRef.current.getBoundingClientRect();
    const overflow = rect.right - (window.innerWidth - VIEWPORT_GAP);
    if (overflow > 0) setOffsetX(-Math.min(overflow, Math.max(0, rect.left - VIEWPORT_GAP)));
  }, [isOpen]);

  // 바깥 클릭·터치·Esc로 닫기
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

  const toggle = () => {
    setOffsetX(0);
    setIsOpen((prev) => !prev);
  };

  return (
    <span ref={rootRef} className={`relative inline-flex align-middle ${className}`}>
      {/* 보이는 크기는 20px, 터치 영역은 before로 44px까지 넓힘 */}
      <button
        type="button"
        onClick={toggle}
        aria-label="수집 주기 보기"
        aria-expanded={isOpen}
        aria-controls={isOpen ? popoverId : undefined}
        className={`relative w-5 h-5 inline-flex items-center justify-center rounded-full transition cursor-pointer before:absolute before:-inset-3 before:content-[''] hover:text-ink hover:bg-surface-soft ${
          isOpen ? 'text-ink bg-surface-soft' : 'text-muted'
        }`}
      >
        <Info className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {isOpen && (
        <span
          ref={popoverRef}
          id={popoverId}
          role="status"
          style={{ left: offsetX }}
          className="absolute top-full mt-1.5 z-50 w-max max-w-[min(18rem,calc(100vw-1rem))] flex items-start gap-1.5 px-3 py-2 bg-surface border border-hairline rounded-input shadow-float text-xs font-normal text-ink whitespace-normal"
        >
          <span className="mt-1 w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" />
          <span>
            <span className="text-muted">수집 주기 · </span>
            {text}
          </span>
        </span>
      )}
    </span>
  );
}
