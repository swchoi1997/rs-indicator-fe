// 상세·데이터 추가를 띄우는 겹창: PC는 오른쪽 서랍, 모바일은 전체 화면. Esc·바깥 누르기로 닫힘, 열면 제목으로 포커스
import React, { useEffect, useId, useRef, type ReactNode } from 'react';
import { ArrowLeft, X } from 'lucide-react';

export const Sheet: React.FC<{
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  onBack?: () => void; // 앞 화면으로 (상세 안에서 일정 → 데이터 이동 등)
  children: ReactNode;
}> = ({ title, subtitle, onClose, onBack, children }) => {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  // 열릴 때: 바탕 스크롤 막고 제목으로 포커스, 닫힐 때: 원래 포커스로
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      opener?.focus();
    };
  }, []);

  // 제목이 바뀌면(다른 데이터로 이동) 다시 제목으로
  useEffect(() => {
    headingRef.current?.focus();
  }, [title]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" tabIndex={-1} aria-label="닫기" onClick={onClose} className="absolute inset-0 bg-overlay-scrim cursor-default" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative h-full w-full sm:max-w-[36rem] bg-canvas text-ink sm:border-l border-hairline flex flex-col shadow-2xl"
      >
        <div className="flex items-start gap-1 px-3 sm:px-5 py-3 border-b border-hairline">
          {onBack && (
            <button type="button" onClick={onBack} aria-label="뒤로" className="w-10 h-10 -ml-1 inline-flex items-center justify-center rounded-pill text-muted hover:text-ink hover:bg-surface-soft cursor-pointer shrink-0">
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="min-w-0 flex-1 py-1.5">
            <h2 id={titleId} ref={headingRef} tabIndex={-1} className="font-display text-lg font-semibold tracking-tight break-words outline-none">
              {title}
            </h2>
            {subtitle && <div className="text-xs text-muted mt-0.5">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} aria-label="닫기" className="w-10 h-10 inline-flex items-center justify-center rounded-pill text-muted hover:text-ink hover:bg-surface-soft cursor-pointer shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4">{children}</div>
      </div>
    </div>
  );
};

// 한 번 더 눌러 확인하는 버튼 (window.confirm 대신 패널 안에서)
export const ConfirmButton: React.FC<{
  label: ReactNode;
  question: string;
  confirmLabel: string;
  className: string;
  confirmClassName: string;
  disabled?: boolean;
  onConfirm: () => void;
}> = ({ label, question, confirmLabel, className, confirmClassName, disabled, onConfirm }) => {
  const [asking, setAsking] = React.useState(false);
  if (!asking) {
    return (
      <button type="button" disabled={disabled} onClick={() => setAsking(true)} className={className}>
        {label}
      </button>
    );
  }
  return (
    <div role="group" aria-label={question} className="basis-full w-full flex flex-wrap items-center gap-2 p-3 rounded-md border border-hairline bg-surface-soft">
      <p className="text-sm text-ink flex-1 min-w-[12rem]">{question}</p>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
        className={confirmClassName}
      >
        {confirmLabel}
      </button>
      <button type="button" onClick={() => setAsking(false)} className="h-10 sm:h-9 px-4 rounded-pill text-sm text-muted hover:text-ink cursor-pointer">
        취소
      </button>
    </div>
  );
};
