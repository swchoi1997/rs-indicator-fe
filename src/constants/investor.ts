// 수급 공통 주체 팔레트 (외국인 노랑 · 개인 초록 · 기관 파랑 · 연기금 빨강): 누적 수급 · 순매수 (1일) · 수급 이력
export type InvestorFlowSubjectKey = 'foreigner' | 'individual' | 'institution' | 'pension_fund';

export interface InvestorFlowSubject {
  key: InvestorFlowSubjectKey;
  label: string;
  cumKey: `${InvestorFlowSubjectKey}_cum_net`;
  netKey: `${InvestorFlowSubjectKey}_net`;
  color: { light: string; dark: string };
}

export const INVESTOR_FLOW_SUBJECTS: InvestorFlowSubject[] = [
  { key: 'foreigner', label: '외국인', cumKey: 'foreigner_cum_net', netKey: 'foreigner_net', color: { light: '#CA8A04', dark: '#FACC15' } },
  { key: 'individual', label: '개인', cumKey: 'individual_cum_net', netKey: 'individual_net', color: { light: '#16A34A', dark: '#4ADE80' } },
  { key: 'institution', label: '기관', cumKey: 'institution_cum_net', netKey: 'institution_net', color: { light: '#2563EB', dark: '#60A5FA' } },
  { key: 'pension_fund', label: '연기금', cumKey: 'pension_fund_cum_net', netKey: 'pension_fund_net', color: { light: '#DC2626', dark: '#F87171' } },
];

// 이동평균 기간 (주봉 4개 = 4주)
export const CUMULATIVE_MA_PERIOD = 4;

// 수급 차트에 겹쳐 그리는 지수선 (주체 색과 겹치지 않는 무채색 잉크)
export const INDEX_LINE_COLOR = { light: '#31302E', dark: '#EDEDED' };

// 수급 차트 점선 격자 (X축 날짜/시간 눈금마다 세로 점선, 다크 모드는 패널 배경 #222보다 밝게)
export const CHART_GRID = { light: '#D9D6D2', dark: '#3A3A3A', dash: '2 4' };

// 수급 이력 표의 기관 상세 열 (기관 합계 뒤에 흐린 헤더로 표시)
export const INSTITUTION_DETAIL_SUBJECTS = [
  { key: 'financial_investment_net', label: '금융투자' },
  { key: 'trust_net', label: '투신' },
  { key: 'private_equity_fund_net', label: '사모' },
  { key: 'bank_net', label: '은행' },
  { key: 'insurance_net', label: '보험' },
  { key: 'other_financial_institution_net', label: '기타금융' },
] as const;
