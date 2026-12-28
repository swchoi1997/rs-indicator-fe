// 관리자 화면 공통 버튼·입력 클래스 (모바일은 터치 높이 40px 이상)
export { BTN_PRIMARY, BTN_SECONDARY } from '../common/buttonStyles';
export const BTN_DANGER =
  'h-10 sm:h-9 px-4 inline-flex items-center justify-center gap-1.5 rounded-pill border border-hairline text-red-600 dark:text-red-400 text-sm hover:border-red-500 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed shrink-0';
export const INPUT =
  'w-full h-10 px-3 rounded-input border border-hairline bg-canvas text-ink text-base sm:text-sm outline-none focus:border-ink disabled:opacity-60';
export const LABEL = 'text-xs font-medium text-muted';
// 하나를 고르는 칩(켜짐은 채움). 수집 일정 편집 · 기본 수집 기간에서 공용
export const CHIP = (on: boolean) =>
  `h-10 sm:h-9 px-3.5 inline-flex items-center rounded-pill border text-sm cursor-pointer whitespace-nowrap ${
    on ? 'border-ink bg-ink text-canvas' : 'border-hairline text-ink hover:border-ink'
  }`;
