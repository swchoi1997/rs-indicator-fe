// 데이터 카탈로그 경고: 이름·심각도·설명, 가장 심각한 톤 (React 없이 쓰는 순수 모듈, 테스트에서도 import)
import type { CatalogWarning } from '../../api/types';

export type Tone = 'error' | 'warn' | 'info';

export const WARNING_META: Record<CatalogWarning, { label: string; tone: Tone; help: string }> = {
  NO_JOB: { label: '수집 코드 없음', tone: 'error', help: '이 데이터를 모으는 수집 코드가 없습니다. 개발 쪽 설정이 필요합니다.' },
  CONFIG_MISMATCH: { label: '설정 다름', tone: 'warn', help: '저장된 외부 코드와 수집 코드에 고정된 대상이 다릅니다. 표시는 실제로 모으는 대상 기준입니다.' },
  NO_SCHEDULE: { label: '일정 없음', tone: 'error', help: '수집 코드는 있지만 일정이 등록되지 않아 정기 수집이 돌지 않습니다.' },
  LAST_RUN_FAILED: { label: '수집 실패', tone: 'error', help: '가장 최근 수집이 실패했습니다. 아래 모으는 곳에서 어느 일정이 실패했는지 보세요.' },
  SCHEDULE_OFF: { label: '일정 꺼짐', tone: 'warn', help: '수집 일정이 꺼져 있어 정기 수집이 돌지 않습니다.' },
  TARGET_OFF_MENU_VISIBLE: { label: '수집 꺼짐 · 메뉴 보임', tone: 'warn', help: '수집은 꺼졌는데 대시보드 메뉴에는 보입니다.' },
  STALE: { label: '데이터 오래됨', tone: 'warn', help: '최신 데이터가 오래됐습니다 (일간 7일, 기준금리 45일 기준).' },
  NO_MENU: { label: '메뉴 없음', tone: 'info', help: '대시보드 메뉴에 연결되지 않았습니다.' },
};

// 경고가 있으면 가장 심각한 톤 (출처 카드·요약용)
export const worstTone = (warnings: CatalogWarning[]): Tone | null => {
  const tones = warnings.map((w) => WARNING_META[w]?.tone).filter(Boolean);
  if (tones.includes('error')) return 'error';
  if (tones.includes('warn')) return 'warn';
  return null;
};

