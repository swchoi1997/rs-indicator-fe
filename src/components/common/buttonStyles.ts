// 버튼 모양: 관리자 화면(adminStyles)과 로그인 화면이 같이 씀 (모바일은 터치 높이 40px 이상)
// 기본 강조색(bg-primary)은 다크 테마에서 배경과 거의 같아 글자색 반전으로 대비 확보
export const BTN_PRIMARY =
  'h-10 sm:h-9 px-4 inline-flex items-center justify-center gap-1.5 rounded-pill bg-primary text-on-primary dark:bg-ink dark:text-canvas text-sm font-medium disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed shrink-0';
export const BTN_SECONDARY =
  'h-10 sm:h-9 px-4 inline-flex items-center justify-center gap-1.5 rounded-pill border border-hairline bg-surface text-ink text-sm hover:border-ink disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed shrink-0';
