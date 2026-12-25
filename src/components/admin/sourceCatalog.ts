// 수집 가능 목록에서 고른 값 채우기·코드 규칙 판별 (화면 없이 계산만)
import type { SourceCatalogItem } from '../../api/types';

export const SYMBOL_PATTERN = /^[A-Z][A-Z0-9_]{1,19}$/;

// 드롭다운에서 고른 항목 → 추가 폼 값 (형식에 맞지 않는 심볼 기본값은 비워 직접 입력)
export const formFromCatalogItem = (it: SourceCatalogItem) => ({
  code: it.code,
  symbol: SYMBOL_PATTERN.test(it.symbol_suggest) ? it.symbol_suggest : '',
  name: it.name,
  unit: it.unit,
});

// 코드 규칙이 정해진 코드 몇 개뿐인지 (예: ^(KOSPI|KOSDAQ)$). 그런 출처는 목록 밖 코드를 직접 등록할 수 없음
export const isClosedCodeList = (pattern: string): boolean => !/[[\]\\*+?{}.]/.test(pattern.replace(/^\^/, '').replace(/\$$/, ''));
