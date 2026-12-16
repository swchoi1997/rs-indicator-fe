import { useState } from 'react';
import { Bug, Mail, Copy, Check, X, Menu, Sun, Moon } from 'lucide-react';
import { SectionTabs } from './layout/SectionTabs';
import type { Section } from './layout/sectionModel';

interface HeaderProps {
  onToggleMobileMenu?: () => void;
  isMobileMenuOpen?: boolean;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  /** 맨 위 두 탭 (TODO 113). 기도원 탭에서는 지표 메뉴가 없어 햄버거도 숨김 */
  section: Section;
  showTemple: boolean;
  onSelectSection: (section: Section) => void;
}

export function Header({
  onToggleMobileMenu,
  isMobileMenuOpen,
  theme,
  onToggleTheme,
  section,
  showTemple,
  onSelectSection,
}: HeaderProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  return (
    <>
      <header className="h-14 lg:h-16 bg-canvas border-b border-hairline pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))] flex items-center justify-between sticky top-0 z-50 transition-colors">
        <div className="flex items-center self-stretch gap-1 sm:gap-3">
          {/* 모바일 햄버거 메뉴 토글 버튼 (최소 44px 터치 타깃 확보, 틴티드 디스크 제거). 지표 추적자 탭에서만 */}
          {section === 'INDICATOR' && (
            <button
              onClick={onToggleMobileMenu}
              className="lg:hidden w-11 h-11 flex items-center justify-center text-ink hover:bg-surface-soft rounded-md transition-colors cursor-pointer shrink-0"
              aria-label="메뉴 열기/닫기"
              title="메뉴 열기/닫기"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          )}

          {/* 큰 분류 두 탭 (TODO 113): 예전 'Indicator Tracker' 글자 자리 */}
          <SectionTabs section={section} showTemple={showTemple} onSelect={onSelectSection} />
        </div>

        <div className="flex items-center space-x-2 sm:space-x-2.5">
          {/* 테마 토글 버튼 (50px 알약/원형 실루엣, hairline 테두리, 클린 호버) */}
          {onToggleTheme && (
            <button
              id="header-theme-toggle-btn"
              onClick={onToggleTheme}
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-hairline bg-surface hover:bg-surface-soft text-ink transition-colors cursor-pointer flex items-center justify-center shrink-0"
              title={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
              aria-label="테마 전환"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-ink" />
              ) : (
                <Moon className="w-4 h-4 text-ink" />
              )}
            </button>
          )}

          {/* 버그 제보 알약 버튼 (50px 알약 실루엣, hairline 테두리) */}
          <button
            onClick={() => setIsModalOpen(true)}
            className="h-10 sm:h-11 px-3.5 sm:px-4 rounded-full text-xs font-medium bg-surface text-ink border border-hairline hover:bg-surface-soft transition-colors cursor-pointer flex items-center space-x-1.5 shrink-0"
            title="버그 제보 및 문의 팝업"
          >
            <Bug className="w-3.5 h-3.5 text-ink shrink-0" />
            <span className="hidden sm:inline">버그 제보</span>
          </button>
        </div>
      </header>

      {/* 버그 제보 모달 팝업 (플랫 에디토리얼 서피스, 틴티드 디스크 제거) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-overlay-scrim p-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] animate-fadeIn">
          <div className="bg-surface border border-hairline rounded-panel p-6 max-w-md w-full space-y-5 relative text-ink">
            {/* 닫기 버튼 */}
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full flex items-center justify-center hover:bg-surface-soft text-muted hover:text-ink transition-colors cursor-pointer"
              title="팝업 닫기"
              aria-label="팝업 닫기"
            >
              <X className="w-4 h-4" />
            </button>

            {/* 모달 타이틀 */}
            <div className="space-y-1">
              <h3 className="text-base font-medium text-ink font-display tracking-tight flex items-center gap-2">
                <Bug className="w-4 h-4 text-ink" />
                버그 제보 및 의견 보내기
              </h3>
              <p className="text-xs text-muted">
                Indicator Tracker 서비스 개선에 참여해 주세요.
              </p>
            </div>

            {/* 메인 내용 박스 */}
            <div className="p-4 bg-surface-soft rounded-md border border-hairline space-y-3.5">
              <p className="text-xs text-ink/80 leading-relaxed">
                서비스 이용 중 발견하신 <span className="font-semibold text-ink">오류/버그</span>, 데이터 시각화 개선 의견, 또는 새롭게 추가되길 원하는 지표가 있으시다면 편하게 제보해 주세요.
              </p>

              {/* 이메일 주소 및 복사 버튼 카드 */}
              <div className="flex items-center justify-between p-3 bg-surface rounded-md border border-hairline font-mono text-xs">
                <span className="text-ink font-medium flex items-center gap-2 truncate">
                  <Mail className="w-4 h-4 text-ink shrink-0" />
                  choisw1997@gmail.com
                </span>

                <button
                  onClick={() => {
                    navigator.clipboard.writeText('choisw1997@gmail.com');
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="px-3.5 py-1.5 rounded-pill bg-primary text-on-primary hover:opacity-90 font-medium text-xs transition-opacity flex items-center gap-1.5 shrink-0 cursor-pointer"
                  title="이메일 주소 복사"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-on-primary" />
                      <span>복사됨!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>복사</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 하단 닫기 알약 버튼 */}
            <div className="flex items-center justify-end pt-1">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-5 py-2.5 rounded-pill bg-primary text-on-primary hover:opacity-90 text-xs font-medium transition-opacity cursor-pointer"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
