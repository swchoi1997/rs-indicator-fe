export interface MarketIndexCandle {
  index_code: string;
  period_type: string;
  date: string;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  volume?: number;
}

export interface InvestorNetDailyItem {
  dt: string;
  market_type: string;
  period_type: string;
  foreigner_net_buy?: number;
  foreigner_net_sell?: number;
  foreigner_net?: number;
  institution_net_buy?: number;
  institution_net_sell?: number;
  institution_net?: number;
  individual_net_buy?: number;
  individual_net_sell?: number;
  individual_net?: number;
  financial_investment_net_buy?: number;
  financial_investment_net_sell?: number;
  financial_investment_net?: number;
  insurance_net_buy?: number;
  insurance_net_sell?: number;
  insurance_net?: number;
  trust_net_buy?: number;
  trust_net_sell?: number;
  trust_net?: number;
  private_equity_fund_net_buy?: number;
  private_equity_fund_net_sell?: number;
  private_equity_fund_net?: number;
  bank_net_buy?: number;
  bank_net_sell?: number;
  bank_net?: number;
  pension_fund_net_buy?: number;
  pension_fund_net_sell?: number;
  pension_fund_net?: number;
  other_financial_institution_net_buy?: number;
  other_financial_institution_net_sell?: number;
  other_financial_institution_net?: number;
}

export interface InvestorNetCumulativeItem {
  dt: string;
  market_type: string;
  period_type: string;
  foreigner_net: number;
  foreigner_cum_net: number;
  institution_net: number;
  institution_cum_net: number;
  individual_net: number;
  individual_cum_net: number;
  pension_fund_net: number;
  pension_fund_cum_net: number;
}

export interface InvestorDailyNetItem {
  sync_at: string;
  foreigner_net: number;
  institution_net: number;
  individual_net: number;
  financial_investment_net: number;
  pension_fund_net: number;
  // 해당 슬롯 시점의 지수 (장중 스냅샷 수집 전이면 null, 구버전 API는 필드 없음)
  index_close?: number | null;
}

export interface InvestorDailyNetResponse {
  market_type: string;
  dt: string;
  is_fallback?: boolean;
  message?: string;
  next_update_at?: string;
  last_sync_at?: string;
  index_code?: string | null;
  index_prev_close?: number | null;
  items: InvestorDailyNetItem[];
}

export interface MacroIndicatorItem {
  symbol: string;
  name?: string;
  period_type: string;
  date: string;
  value: number;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  unit?: string;
}

export interface TrackedStock {
  id: number;
  stock_code: string;
  stock_name: string;
  market: string;
  is_active: boolean;
}

/** 미국 종목 찾기 한 줄 (GET /stocks/search, TODO 027 '다른 종목 보기') */
export interface UsStockSearchItem {
  stock_code: string;
  stock_name: string;
  market: string;
}

export interface UsStockSearchResult {
  items: UsStockSearchItem[];
}

/** 미국 종목 현재가 (TODO 104, 기도원 팻말 아래 가격). Yahoo 값이라 지연될 수 있음 */
export interface UsQuote {
  symbol: string;
  price: number;
  prev_close: number | null;
  change_pct: number | null;
  /** REGULAR: 정규장 중, CLOSED: 장 닫힘 (price 는 마지막 종가) */
  market_state: string;
  /** YYYYMMDD (뉴욕 날짜) */
  trade_date: string | null;
  /** 서버가 값을 받은 시각 'YYYY-MM-DD HH:MM:SS' */
  as_of: string;
}

export interface StockCandle {
  stock_code: string;
  period_type: string;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  currency?: string;
  updated_at?: string;
}

// 토스 종목별 일별 데이터 (GET /stocks/{code}/daily-trends): 수량 주, 금액 원, 비율은 소수(0.5046 = 50.46%), 공개 전이면 null
export interface StockDailyTrend {
  stock_code: string;
  date: string;
  individual_net: number | null;
  foreigner_net: number | null;
  institution_net: number | null;
  other_corp_net: number | null;
  pension_net: number | null;
  foreigner_holding_qty: number | null;
  foreigner_holding_rate: number | null;
  program_arbitrage_net: number | null;
  program_non_arbitrage_net: number | null;
  short_volume: number | null;
  short_amount: number | null;
  short_volume_rate: number | null;
  margin_new_qty: number | null;
  margin_return_qty: number | null;
  margin_balance_qty: number | null;
  margin_balance_rate: number | null;
  stock_loan_balance_qty: number | null;
  lending_execution_qty: number | null;
  lending_repayment_qty: number | null;
  lending_balance_qty: number | null;
  lending_balance_amount: number | null;
}

export interface PolicyRateTimelineItem {
  date: string;
  RATE_US?: number | null;
  RATE_KR?: number | null;
  RATE_JP?: number | null;
  RATE_EU?: number | null;
  RATE_GB?: number | null;
  RATE_CN?: number | null;
  spread_kr_us?: number | null;
  spread_us_jp?: number | null;
  spread_us_eu?: number | null;
}

export interface PolicyRatesResponse {
  latest_rates: Record<string, { symbol: string; date: string; value: number }>;
  timeline: PolicyRateTimelineItem[];
}


// ==========================================
// 사용자 정의 지표 / 관리자 (백엔드 app/domains/custom_indicator, app/domains/admin 스키마와 동일)
// ==========================================
// 공개 봉 데이터는 거시 지표와 같은 모양 (CustomIndicatorCandleSchema)
export type CustomIndicatorCandle = MacroIndicatorItem;

export interface AdminToken {
  token: string;
  expires_at: number; // epoch 초
}

export interface AdminMe {
  expires_at: number;
}

// 지표에 연결된 메뉴 항목 (대시보드 노출 = item_is_active && category_is_active)
export interface CustomIndicatorMenuLink {
  item_code: string;
  item_name: string;
  category_code: string;
  category_name: string | null;
  item_is_active: boolean;
  category_is_active: boolean;
}

export interface CustomIndicator {
  id: number;
  code: string;
  name: string;
  description: string | null;
  unit: string | null;
  menu_item: CustomIndicatorMenuLink | null;
  last_run_at: string | null;
  last_status: 'SUCCESS' | 'FAILED' | null;
  last_error: string | null;
  last_row_count: number | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface CustomIndicatorDetail extends CustomIndicator {
  sql_text: string;
}

export interface CustomIndicatorInput {
  name: string;
  description: string;
  unit: string;
  sql_text: string;
}

export interface CustomIndicatorCreateInput extends CustomIndicatorInput {
  code: string;
}

export interface CandlePoint {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface CustomIndicatorPreview {
  ok: boolean;
  error: string | null;
  columns: string[];
  rows: Record<string, string | number | null>[];
  row_count: number;
  truncated: boolean;
  elapsed_ms: number;
  candles: CandlePoint[];
}

export interface RunRequestAccepted {
  status: string;
  request_id: string;
  request_type: string;
  target: string;
  message: string;
}

export interface BatchRunRequestStatus {
  request_id: string;
  request_type: string;
  target: string;
  stock_code: string | null;
  status: 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED';
  result: unknown;
  error_message: string | null;
  requested_at: string | null;
  started_at: string | null;
  finished_at: string | null;
}

export interface DbSchemaTable {
  table_name: string;
  columns: { column_name: string; data_type: string }[];
}

export interface DbSchemaResponse {
  ok: boolean;
  error: string | null;
  tables: DbSchemaTable[];
}

// ==========================================
// 관리자 운영 (백엔드 app/domains/admin/ops_schemas.py 와 동일)
// ==========================================
export interface AdminMenuItem {
  id: number;
  category_code: string;
  item_code: string;
  item_name: string;
  target_type: string;
  target_symbol: string | null;
  route_path: string | null;
  display_order: number;
  is_active: boolean;
  deletable: boolean; // 사용자 지표·관리자가 추가한 거시 지표 항목만 삭제 가능
  movable: boolean; // 다른 카테고리로 옮기기 (사용자 지표 항목만)
}

export interface AdminMenuCategory {
  id: number;
  category_code: string;
  category_name: string;
  icon: string | null;
  display_order: number;
  is_active: boolean;
  items: AdminMenuItem[];
}

export interface AdminTrackedStock {
  id: number;
  stock_code: string;
  stock_name: string;
  market: string | null;
  is_active: boolean;
  created_at: string | null;
}

export interface AdminMacroConfig {
  id: number;
  provider: string;
  series_id: string;
  symbol: string;
  name: string;
  unit: string | null;
  is_active: boolean;
  editable: boolean;
  backfill_task: string | null;
  deletable: boolean; // 관리자 화면에서 추가한 Yahoo 지표만 (sync_yahoo_macro 수집)
}

export interface AdminMarketIndexConfig {
  id: number;
  index_code: string;
  index_name: string; // 토스 지수 조회 키
  is_active: boolean;
  deletable: boolean; // 관리자 화면에서 추가한 지수만
}

export interface AdminLastRun {
  status: string;
  affected_rows: number | null;
  error_message: string | null;
  elapsed_ms: number;
  started_at: string | null;
  finished_at: string | null;
}

export interface AdminBatchSchedule {
  job_id: string;
  job_name: string;
  target_type: string | null;
  day_of_week: string;
  hour: string;
  minute: string;
  is_enabled: boolean;
  description: string | null;
  updated_at: string | null;
  next_update_at: string | null;
  last_run: AdminLastRun | null;
}

export interface AdminBatchScheduleUpdateResult {
  schedule: AdminBatchSchedule;
  reload_request_id: string | null;
}

export interface AdminBatchJobRun {
  id: number;
  job_id: string;
  status: 'SUCCESS' | 'FAILED';
  affected_rows: number | null;
  error_message: string | null;
  elapsed_ms: number;
  started_at: string | null;
  finished_at: string | null;
}

// 초기 수집 날짜 구간 (YYYYMMDD). 시작일이 없으면 기본 개수만큼, 종료일이 없으면 오늘까지
export interface InitDateRange {
  start_date: string;
  end_date?: string;
}

export interface AdminRunRequest {
  request_id: string;
  request_type: string;
  target: string;
  stock_code: string | null;
  params: { start_date?: string; end_date?: string } | null; // 초기 수집 날짜 구간
  status: 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED';
  result: unknown;
  error_message: string | null;
  waiting_seconds: number | null; // 요청 후 지난 초 (DB 시계 기준)
  requested_at: string | null;
  started_at: string | null;
  finished_at: string | null;
}

export interface AdminRunAccepted {
  status: string;
  message: string;
  requests: { request_id: string; request_type: string; target: string; stock_code: string | null }[];
}

// ==========================================
// 관리자: 데이터 카탈로그 (데이터별 출처·수집 배치·최신 날짜·연결 메뉴·경고)
// ==========================================
export type CatalogWarning =
  | 'NO_JOB'
  | 'CONFIG_MISMATCH'
  | 'NO_SCHEDULE'
  | 'SCHEDULE_OFF'
  | 'TARGET_OFF_MENU_VISIBLE'
  | 'STALE'
  | 'LAST_RUN_FAILED'
  | 'NO_MENU';

export interface CatalogMenuRef {
  item_code: string;
  item_name: string;
  category_code: string;
  category_name: string | null;
  is_active: boolean;
  category_is_active: boolean;
}

export interface CatalogJob {
  job_id: string;
  has_schedule: boolean;
  is_enabled: boolean;
  day_of_week: string | null;
  hour: string | null;
  minute: string | null;
  next_run_at: string | null;
  last_run: AdminLastRun | null;
}

export interface CatalogSource {
  provider: string;
  external_code: string | null;
  latest_date: string | null; // YYYYMMDD
  job: CatalogJob;
}

export interface CatalogTarget {
  kind: 'macro' | 'index' | 'stock' | 'custom';
  key: string;
  is_active: boolean;
  editable: boolean;
}

export interface CatalogDataset {
  key: string; // macro:US10Y, index:0001, stock:005930, investor:net, custom:KRW_NASDAQ
  group: string;
  label: string;
  target: CatalogTarget | null;
  sources: CatalogSource[];
  latest_date: string | null;
  menu_items: CatalogMenuRef[];
  warnings: CatalogWarning[];
  /** TRADINGVIEW: 외부 차트로 보여 주고 수집하지 않음 (미국 관심 종목, TODO 025) */
  viewer?: string | null;
}

export interface CatalogProvider {
  code: string;
  name: string;
  supplies: string;
  needs_key: boolean;
  key_configured: boolean | null;
  dataset_count: number;
  warning_count: number;
  last_run_at: string | null;
  last_run_status: string | null;
}

export interface AdminDataCatalog {
  generated_at: string;
  groups: { code: string; label: string }[];
  providers: CatalogProvider[];
  datasets: CatalogDataset[];
}

// ==========================================
// 관리자: 수집 대상 추가 (출처별 입력 규칙, 미리보기)
// ==========================================
export interface SourceForm {
  provider: string; // YFINANCE, FRED, ...
  name: string;
  storage: 'macro' | 'index';
  menu_category: string;
  code_label: string;
  code_pattern: string; // 백엔드 정규식 (Python 문법, JS RegExp와 호환되는 범위만 사용)
  code_example: string;
  symbol_example: string;
  name_example: string;
  unit_example: string;
  hint: string;
  key_setting: string | null;
  key_configured: boolean | null; // null: API 키가 필요 없는 출처
  collect_job: string; // 새로 추가하면 수집하는 배치 job_id
  collect_note: string; // 수집 형태 안내 (예: 일봉·주봉 OHLC)
}

// 수집 가능 목록 ('수집 대상 추가' 드롭다운, 기본 목록 SEED + 관리자 등록 ADMIN)
export type CatalogCadence = 'D' | 'W' | 'M' | 'Q' | 'Y';

export interface SourceCatalogItem {
  provider: string; // YFINANCE, FRED, TOSS_INDEX, TOSS
  code: string;
  name: string;
  name_en: string | null;
  category: string;
  unit: string;
  cadence: CatalogCadence;
  symbol_suggest: string;
  description: string | null;
  origin: 'SEED' | 'ADMIN';
  is_active: boolean; // false면 드롭다운에서 숨김
  sort_order: number;
  collected: boolean; // 이미 수집 대상에 있음 (꺼 둔 대상 포함)
}

export interface SourceCatalogInput {
  provider: string;
  code: string;
  name: string;
  name_en?: string | null;
  category: string;
  unit: string;
  cadence: CatalogCadence;
  symbol_suggest: string;
  description?: string | null;
}

export interface SourceCatalogUpdate {
  name: string;
  category: string;
  unit: string;
  is_active: boolean;
}

// 미리보기 결과 (batch_run_requests.result, 저장하지 않음)
// 관심 종목 확인 (POST /admin/targets/stocks/preview → batch-run-requests 의 result, app/batch/sources.run_stock_preview)
export interface StockPreviewSource {
  key: 'toss' | 'krx';
  label: string;
  count: number;
  latest_date: string | null;
  points: { date: string; value: number }[];
  error: string | null;
}

export interface StockPreviewResult {
  code: string;
  found: boolean;
  name: string | null;
  market: string | null;
  listing_error: string | null;
  sources: StockPreviewSource[];
}

// 관심 종목 추가: 종목 목록 찾기 (GET /admin/targets/stocks/search, 016)
export interface StockSearchItem {
  stock_code: string;
  stock_name: string;
  market: string | null;
  /** 이미 관심 종목에 있음 */
  tracked: boolean;
}

export interface StockSearchResult {
  items: StockSearchItem[];
  /** 0 이면 워커가 아직 종목 목록을 받지 않음 */
  listing_count: number;
  listing_updated_at: string | null;
}

export interface TargetPreviewResult {
  provider: string;
  code: string;
  count: number;
  cadence: 'D' | 'W' | 'M' | 'Q' | 'Y' | '?';
  first_date: string | null;
  latest_date: string | null;
  points: { date: string; value: number }[];
}

// 과거 데이터 기본 수집 기간 (날짜를 고르지 않은 초기 수집이 받는 양)
export interface AdminInitPeriod {
  years: number;
  counts: Record<string, number>; // 봉 종류별 최초 수집 개수 {D, W, M, Y}
}

// 거시 경제 묶음 화면: 물가 지표 · 고용 지표 (GET /market/macro-series-group, TODO 022)
export type MacroSeriesTransform = 'yoy' | 'mom_diff' | 'level';

export interface MacroSeriesPoint {
  /** YYYYMMDD (월간은 그 달 1일, 주간은 주말) */
  date: string;
  value: number;
  /** yoy: 전년 같은 달 대비 %, mom_diff: 직전 대비 증감, level: null */
  change: number | null;
}

export interface MacroSeries {
  symbol: string;
  name: string;
  unit: string;
  transform: MacroSeriesTransform;
  source: string;
  core: boolean;
  latest: MacroSeriesPoint | null;
  points: MacroSeriesPoint[];
}

export interface MacroSeriesGroupResponse {
  group: string;
  title: string;
  series: MacroSeries[];
}

/** 전체 공지 (TODO 056): GET /notices/active (없으면 null) */
export interface ActiveNotice {
  notice_id: number;
  version: number;
  title: string;
  body_md: string;
  updated_at: string | null;
}

/** 관리자 공지 (GET/POST/PUT /admin/notices) */
export interface AdminNotice {
  notice_id: number;
  version: number;
  title: string;
  body_md: string;
  is_active: boolean;
  starts_at: string | null; // 'YYYY-MM-DD HH:MM:SS'
  ends_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface AdminNoticeInput {
  title: string;
  body_md: string;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
  reshow: boolean; // 고칠 때 버전을 올려 모두에게 다시 보여줌
}

/** 오늘의 투표 (TODO 055) */
export type VoteDirection = 'UP' | 'DOWN';

export interface FunPlayerMe {
  nickname: string;
  graded: number; // 채점된 투표 수 (보합 제외)
  correct: number;
  accuracy: number | null; // %
  streak: number;
  rank: number | null; // 채점 rank_min_votes 회 이상일 때만
  rank_min_votes: number;
}

export interface FunTransfer {
  token: string;
  expires_at: string; // 'YYYY-MM-DD HH:MM:SS' (한국 시간)
}

export interface VoteCounts {
  up: number;
  down: number;
}

export interface VoteQuestion {
  question_id: number;
  question_date: string; // YYYYMMDD
  market: 'KR' | 'US' | string;
  target_type: 'INDEX' | 'STOCK' | string;
  target_code: string;
  target_name: string;
  base_date: string; // YYYYMMDD
  base_close: number;
  base_change_pct: number | null; // 기준일 등락률 % (TODO 057, 이전 문제는 null)
  closes_at: string; // 'YYYY-MM-DD HH:MM:SS' (한국 시간)
  result_min_date: string; // YYYYMMDD (현지)
  result: 'UP' | 'DOWN' | 'FLAT' | null;
  result_date: string | null;
  result_close: number | null;
  change_pct: number | null;
}

export interface VoteToday {
  enabled: boolean; // 관리자가 끄면 false, question 은 null (TODO 057)
  question: VoteQuestion | null;
  is_open: boolean;
  my_vote: VoteDirection | null;
  counts: VoteCounts | null; // 투표했거나 마감된 뒤에만
}

export interface VoteResultItem {
  question: VoteQuestion;
  counts: VoteCounts;
  my_vote: VoteDirection | null;
}

export interface VoteResults {
  items: VoteResultItem[];
}

export interface RankingItem {
  rank: number;
  nickname: string;
  graded: number;
  correct: number;
  accuracy: number;
}

export interface VoteRanking {
  min_votes: number;
  items: RankingItem[];
}

// ---------- 관리자: 오늘의 투표 켜기/끄기 · 날짜별 대상 (TODO 057) ----------
export interface FunFeatureFlag {
  feature_code: string;
  is_enabled: boolean;
}

export interface FunFeatureFlags {
  items: FunFeatureFlag[];
}

export interface VoteCandidate {
  market: 'KR' | 'US' | string;
  target_type: 'INDEX' | 'STOCK' | string;
  target_code: string;
  name: string;
}

export interface VoteCandidates {
  items: VoteCandidate[];
}

export interface VoteScheduleEntry {
  market: string;
  target_type: string;
  target_code: string;
  display_name: string;
}

export interface VoteScheduleInput {
  target_type: 'INDEX' | 'STOCK';
  target_code: string;
  display_name: string;
}

export interface VoteCalendarQuestion {
  question_id: number;
  market: string;
  target_type: string;
  target_code: string;
  target_name: string;
  result: 'UP' | 'DOWN' | 'FLAT' | null;
  change_pct: number | null;
  vote_count: number;
}

export interface VoteCalendarDay {
  date: string; // YYYYMMDD
  weekday: number; // 0=월 ~ 6=일
  schedule: VoteScheduleEntry | null;
  question: VoteCalendarQuestion | null;
}

export interface VoteCalendar {
  month: string; // YYYYMM
  today: string; // 서버 기준 오늘 YYYYMMDD
  days: VoteCalendarDay[];
}

// 주식 기도원 실시간 서버 인원 (TODO 065·066·101, Rust realtime GET /ws/temple/status)
// TODO 101: 세계 하나. 예전 사원별 칸(KOSPI·KOSDAQ·US·*_waiting·*_open)은 서버에서 없어짐
export interface TempleStatus {
  /** 모든 관의 입장 인원 */
  total: number;
  /** 대기열 인원 */
  waiting: number;
  /** 열린 관 수 (0~2, 2 = 2관 운영 중) */
  instances: number;
  /** 구역별 인원 (관을 합친 값, 서버가 1초마다 갱신) */
  zones: { kr_room: number; us_room: number; corridor: number; yard: number };
  enabled: boolean;
}

/** 관리자 방문 통계 (GET /admin/analytics/live, TODO 118) */
export interface VisitorDayStats {
  visitors: number;
  page_views: number | null; // 어제 같은 시각 비교에서는 null (PV는 하루 누적이라 시각으로 못 자름)
  new_users: number;
  mobile: number;
  pc: number;
}

export interface VisitorHourly {
  hour: number; // 0~23
  today: number;
  yesterday: number;
}

export interface VisitorDaily {
  dt: string; // YYYYMMDD
  visitors: number;
  page_views: number;
  new_users: number;
}

export interface AdminLiveStats {
  generated_at: string; // 'YYYY-MM-DD HH:MM:SS' (서버 시간)
  today: string; // YYYYMMDD
  today_stats: VisitorDayStats;
  yesterday_until_now: VisitorDayStats;
  yesterday_total: VisitorDayStats;
  hourly: VisitorHourly[];
  daily: VisitorDaily[];
  wau: number;
  mau: number;
}

// 사이트 로그인 (TODO 133). 토큰은 쿠키로만 오고 본문에는 없음
export interface SiteSession {
  logged_in: boolean;
}
