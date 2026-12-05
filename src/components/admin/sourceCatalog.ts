// 수집 가능 목록 드롭다운·수집 방식 안내 (화면 없이 계산만)
import type { AdminBatchSchedule, AdminDataCatalog, CatalogDataset, SourceCatalogItem, SourceForm } from '../../api/types';
import { describeSchedule } from '../../utils/schedule.ts';

export const SYMBOL_PATTERN = /^[A-Z][A-Z0-9_]{1,19}$/;

export interface CatalogGroup {
  category: string;
  items: SourceCatalogItem[];
}

// 숨긴 항목 제외, 이름·코드·원문 이름으로 걸러 서버 순서(분류 → 정렬 순서)대로 분류별로 묶음
export const groupCatalog = (items: SourceCatalogItem[], query: string): CatalogGroup[] => {
  const q = query.trim().toLowerCase();
  const groups: CatalogGroup[] = [];
  for (const it of items) {
    if (!it.is_active) continue;
    if (q && ![it.name, it.code, it.name_en ?? ''].some((v) => v.toLowerCase().includes(q))) continue;
    let g = groups.find((x) => x.category === it.category);
    if (!g) {
      g = { category: it.category, items: [] };
      groups.push(g);
    }
    g.items.push(it);
  }
  return groups;
};

export const catalogOptionLabel = (it: SourceCatalogItem): string =>
  `${it.name} · ${it.code}${it.collected ? ' (이미 추가됨)' : ''}`;

// 드롭다운에서 고른 항목 → 추가 폼 값 (형식에 맞지 않는 심볼 기본값은 비워 직접 입력)
export const formFromCatalogItem = (it: SourceCatalogItem) => ({
  code: it.code,
  symbol: SYMBOL_PATTERN.test(it.symbol_suggest) ? it.symbol_suggest : '',
  name: it.name,
  unit: it.unit,
});

export interface CollectMethodSummary {
  jobId: string;
  schedule: string | null; // null: 아직 불러오는 중
  note: string;
  datasets: CatalogDataset[]; // 이 출처의 공용 배치가 지금 수집하는 데이터
}

export const collectMethodSummary = (
  source: SourceForm,
  catalog: AdminDataCatalog | null,
  schedules: AdminBatchSchedule[] | null
): CollectMethodSummary => {
  let schedule: string | null = null;
  if (schedules) {
    const s = schedules.find((x) => x.job_id === source.collect_job);
    schedule = !s ? '스케줄 없음' : !s.is_enabled ? '스케줄 꺼짐' : describeSchedule(s.day_of_week, s.hour, s.minute);
  }
  const datasets = (catalog?.datasets ?? []).filter((d) => d.sources.some((src) => src.job.job_id === source.collect_job));
  return { jobId: source.collect_job, schedule, note: source.collect_note, datasets };
};

// 코드 규칙이 정해진 코드 몇 개뿐인지 (예: ^(KOSPI|KOSDAQ)$). 그런 출처는 목록 밖 코드를 직접 등록할 수 없음
export const isClosedCodeList = (pattern: string): boolean => !/[[\]\\*+?{}.]/.test(pattern.replace(/^\^/, '').replace(/\$$/, ''));
