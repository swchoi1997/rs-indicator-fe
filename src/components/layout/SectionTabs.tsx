import type { Section } from './sectionModel';

interface SectionTabsProps {
  section: Section;
  /** 기도원이 꺼져 있으면 '지표 추적자'만 보임 */
  showTemple: boolean;
  onSelect: (section: Section) => void;
}

/** 머리글 왼쪽의 큰 분류 두 개 (TODO 113). 지금 탭은 진한 글자 + 머리글 아래 선에 붙은 파란 밑줄 */
export function SectionTabs({ section, showTemple, onSelect }: SectionTabsProps) {
  const tabs: { id: Section; label: string; title: string }[] = [
    { id: 'INDICATOR', label: '지표 추적자', title: section === 'TEMPLE' ? '보던 지표 화면으로 돌아가기' : 'HOME 대시보드로 이동' },
    ...(showTemple ? [{ id: 'TEMPLE' as const, label: '주식 기도원', title: '주식 기도원으로 이동' }] : []),
  ];

  return (
    <nav aria-label="큰 분류" className="flex self-stretch gap-1 sm:gap-3">
      {tabs.map((tab) => {
        const active = tab.id === section;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSelect(tab.id)}
            aria-current={active ? 'page' : undefined}
            title={tab.title}
            className={`relative h-full px-2 whitespace-nowrap font-display text-[15px] sm:text-lg tracking-tight cursor-pointer transition-colors focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-(--color-notion-blue) ${
              active
                ? "font-semibold text-ink after:content-[''] after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:bg-(--color-notion-blue)"
                : 'font-medium text-muted hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
