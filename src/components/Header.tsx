import { useState } from 'react';
import { TrendingUp, Bug, Mail, Copy, Check, X, Menu, Sun, Moon } from 'lucide-react';

interface HeaderProps {
  onToggleMobileMenu?: () => void;
  isMobileMenuOpen?: boolean;
  onGoHome?: () => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

export function Header({ onToggleMobileMenu, isMobileMenuOpen, onGoHome, theme, onToggleTheme }: HeaderProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  return (
    <>
      <header className="h-12 lg:h-16 bg-[#FFFFFF]/95 dark:bg-[#1E1E1E]/95 border-b border-[#DADCE0] dark:border-[#333333] backdrop-blur-md px-2.5 sm:px-6 flex items-center justify-between sticky top-0 z-50 transition-colors shadow-sm">
        <div className="flex items-center space-x-2 sm:space-x-3">
          {/* 모바일 햄버거 메뉴 토글 버튼 (화면 < 1024px 시 노출) */}
          <button
            onClick={onToggleMobileMenu}
            className="lg:hidden p-1.5 rounded-lg bg-[#F1F3F4] hover:bg-[#E8EAED] text-[#444746] dark:bg-[#242424] dark:hover:bg-[#2D2D2D] dark:text-[#E3E3E3] border border-[#DADCE0] dark:border-[#333333] transition cursor-pointer shrink-0"
            aria-label="메뉴 열기/닫기"
            title="메뉴 열기/닫기"
          >
            {isMobileMenuOpen ? <X className="w-4 h-4 lg:w-5 lg:h-5" /> : <Menu className="w-4 h-4 lg:w-5 lg:h-5" />}
          </button>

          {/* 로고 & 타이틀 (클릭 시 HOME으로 이동) */}
          <div
            onClick={onGoHome}
            className="flex items-center space-x-2.5 sm:space-x-3 cursor-pointer select-none group"
            title="HOME 대시보드로 이동"
          >
            <div className="w-7 h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-lg lg:rounded-xl bg-gradient-to-tr from-[#0B57D0] via-indigo-600 to-cyan-500 flex items-center justify-center shadow-md shadow-blue-500/20 shrink-0 group-hover:scale-105 transition-transform">
              <TrendingUp className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="flex items-baseline space-x-1.5 sm:space-x-2">
              <h1 className="text-sm sm:text-lg font-bold text-[#1F1F1F] dark:text-[#E3E3E3] tracking-tight group-hover:text-[#0B57D0] dark:group-hover:text-[#A8C7FA] transition-colors">
                Indicator Tracker
              </h1>
              <span className="text-[10px] sm:text-xs text-[#5F6368] dark:text-[#8E918F] font-medium px-2 py-0.5 rounded-full bg-[#F1F3F4] dark:bg-[#242424] border border-[#DADCE0] dark:border-[#333333]">v1.1</span>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {/* 테마 토글 버튼 (Material 3 Top App Bar Quick Action) */}
          {onToggleTheme && (
            <button
              id="header-theme-toggle-btn"
              onClick={onToggleTheme}
              className="p-1.5 lg:p-2 rounded-lg lg:rounded-xl bg-[#F1F3F4] hover:bg-[#E8EAED] text-[#444746] dark:bg-[#242424] dark:hover:bg-[#2D2D2D] dark:text-[#E3E3E3] border border-[#DADCE0] dark:border-[#333333] transition cursor-pointer flex items-center justify-center shadow-sm"
              title={theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환'}
              aria-label="테마 전환"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[#0B57D0]" />
              )}
            </button>
          )}

          {/* 버그 제보 팝업창 모달 버튼 */}
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center space-x-1 px-2.5 py-1 lg:px-3.5 lg:py-1.5 rounded-full text-[11px] lg:text-xs font-semibold bg-[#FCE8E6] hover:bg-[#FAD2CF] text-[#B3261E] border border-[#FAD2CF] dark:bg-rose-500/10 dark:hover:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/20 transition cursor-pointer shadow-sm"
            title="버그 제보 및 문의 팝업창 띄우기"
          >
            <Bug className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-rose-500 dark:text-rose-400 shrink-0" />
            <span className="hidden xs:inline">버그 제보</span>
          </button>
        </div>
      </header>

      {/* 우측 상단 버그 제보 팝업창 모달 */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="bg-[#FFFFFF] dark:bg-[#242424] border border-[#DADCE0] dark:border-[#333333] rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-5 relative text-[#1F1F1F] dark:text-[#E3E3E3]">
            {/* 닫기 (X) 버튼 */}
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-[#F1F3F4] dark:hover:bg-white/10 text-[#747775] hover:text-[#1F1F1F] dark:text-[#8E918F] dark:hover:text-[#FFFFFF] transition cursor-pointer"
              title="팝업 닫기"
            >
              <X className="w-5 h-5" />
            </button>

            {/* 헤더 아이콘 & 타이틀 */}
            <div className="flex items-center space-x-3.5">
              <div className="w-11 h-11 rounded-xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center shrink-0">
                <Bug className="w-6 h-6 text-rose-500 dark:text-rose-400" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-[#1F1F1F] dark:text-[#E3E3E3]">
                  버그 제보 및 의견 보내기
                </h3>
                <p className="text-xs text-[#5F6368] dark:text-[#8E918F] mt-0.5">
                  Indicator Tracker 서비스 개선에 참여해 주세요.
                </p>
              </div>
            </div>

            {/* 메인 내용 박스 */}
            <div className="p-4 bg-[#F8F9FA] dark:bg-[#1E1E1E] rounded-xl border border-[#DADCE0] dark:border-[#333333] space-y-3.5">
              <p className="text-xs text-[#444746] dark:text-[#C4C7C5] leading-relaxed">
                서비스 이용 중 발견하신 <span className="text-rose-600 dark:text-rose-400 font-semibold">오류/버그</span>, 데이터 시각화 개선 의견, 또는 새롭게 추가되길 원하는 지표가 있으시다면 편하게 제보해 주세요!
              </p>

              {/* 이메일 주소 및 복사 버튼 카드 */}
              <div className="flex items-center justify-between p-3 bg-[#FFFFFF] dark:bg-[#2A2A2A] rounded-xl border border-[#DADCE0] dark:border-[#333333] font-mono text-xs shadow-sm">
                <span className="text-[#0B57D0] dark:text-[#A8C7FA] font-medium flex items-center gap-2 truncate">
                  <Mail className="w-4 h-4 text-[#0B57D0] dark:text-[#A8C7FA] shrink-0" />
                  choisw1997@gmail.com
                </span>

                <button
                  onClick={() => {
                    navigator.clipboard.writeText('choisw1997@gmail.com');
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0B57D0] hover:bg-[#174EA6] text-[#FFFFFF] font-semibold text-xs transition flex items-center gap-1 shrink-0 cursor-pointer shadow-sm"
                  title="이메일 주소 복사"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-white" />
                      <span>복사됨!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-white" />
                      <span>복사</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 하단 액션 버튼 */}
            <div className="flex items-center justify-end pt-1">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-[#174EA6] text-[#FFFFFF] text-xs font-semibold shadow-sm transition cursor-pointer"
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
