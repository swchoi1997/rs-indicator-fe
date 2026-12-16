// 방문자 화면 팝업 틀 (TODO 056 공지, 055 투표 공용): PC는 가운데 창, 모바일은 아래에서 올라오는 창
// Esc·바깥 누르기 = onClose. 열리면 바탕 스크롤을 막고 제목으로 포커스, 닫히면 원래 포커스로
import React, { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export const PopupShell: React.FC<{
  title: ReactNode;
  icon?: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}> = ({ title, icon, onClose, footer, children }) => {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    headingRef.current?.focus();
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

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-6 sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]">
      <button type="button" tabIndex={-1} aria-label="닫기" onClick={onClose} className="absolute inset-0 bg-overlay-scrim cursor-default" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full sm:max-w-lg max-h-[85vh] flex flex-col bg-surface text-ink border border-hairline rounded-t-panel sm:rounded-panel shadow-float pb-[env(safe-area-inset-bottom)]"
      >
        {/* 모바일 손잡이 */}
        <div className="sm:hidden flex justify-center pt-2" aria-hidden="true">
          <span className="w-10 h-1 rounded-pill bg-hairline" />
        </div>
        <div className="flex items-start gap-2 px-5 pt-3 sm:pt-5 pb-3 border-b border-hairline">
          {icon}
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className="flex-1 min-w-0 font-display text-base sm:text-lg font-semibold tracking-tight break-words outline-none">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="닫기" className="w-11 h-11 -mr-2 -mt-2 inline-flex items-center justify-center rounded-pill text-muted hover:text-ink hover:bg-surface-soft cursor-pointer shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <div className="flex gap-2 px-5 py-3 border-t border-hairline">{footer}</div>}
      </div>
    </div>
  );
};

export const POPUP_BTN_SECONDARY =
  'flex-1 sm:flex-none h-12 sm:h-10 px-4 inline-flex items-center justify-center rounded-pill border border-hairline bg-surface text-ink text-sm hover:border-ink cursor-pointer';
export const POPUP_BTN_PRIMARY =
  'flex-1 sm:flex-none sm:ml-auto h-12 sm:h-10 px-6 inline-flex items-center justify-center rounded-pill bg-(--color-notion-blue) hover:bg-(--color-notion-blue-active) text-white text-sm font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
