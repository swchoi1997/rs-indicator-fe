interface SectionTabsProps {
  inTemple: boolean;
  /** 지표 화면에서 기도원으로 */
  onOpenTemple?: () => void;
}

/** 머리글 왼쪽의 '주식 기도원' 탭 (TODO 113). 지표 화면은 주소로만 들어가므로 탭이 없다 (TODO 133). 지금 화면이면 진한 글자 + 파란 밑줄 */
export function SectionTabs({ inTemple, onOpenTemple }: SectionTabsProps) {
  return (
    <nav aria-label="큰 분류" className="flex self-stretch">
      <button
        type="button"
        onClick={onOpenTemple}
        aria-current={inTemple ? 'page' : undefined}
        title={inTemple ? '주식 기도원' : '주식 기도원으로 이동'}
        className={`relative h-full px-2 whitespace-nowrap font-display text-[15px] sm:text-lg tracking-tight cursor-pointer transition-colors focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-(--color-notion-blue) ${
          inTemple
            ? "font-semibold text-ink after:content-[''] after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:bg-(--color-notion-blue)"
            : 'font-medium text-muted hover:text-ink'
        }`}
      >
        주식 기도원
      </button>
    </nav>
  );
}
