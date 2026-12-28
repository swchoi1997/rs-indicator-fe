import axios from 'axios';
import type {
  MarketIndexCandle,
  InvestorNetDailyItem,
  InvestorNetCumulativeItem,
  InvestorDailyNetResponse,
  MacroIndicatorItem,
  TrackedStock,
  UsStockSearchResult,
  UsQuote,
  StockCandle,
  StockDailyTrend,
  PolicyRatesResponse,
  CustomIndicatorCandle,
  AdminToken,
  AdminMe,
  CustomIndicator,
  CustomIndicatorDetail,
  CustomIndicatorInput,
  CustomIndicatorCreateInput,
  CustomIndicatorPreview,
  RunRequestAccepted,
  BatchRunRequestStatus,
  DbSchemaResponse,
  AdminDataCatalog,
  AdminInitPeriod,
  StockSearchResult,
  MacroSeriesGroupResponse,
  InitDateRange,
  SourceCatalogInput,
  SourceCatalogItem,
  SourceCatalogUpdate,
  SourceForm,
  AdminMenuCategory,
  AdminMenuItem,
  AdminTrackedStock,
  AdminMacroConfig,
  AdminMarketIndexConfig,
  AdminBatchSchedule,
  AdminBatchScheduleUpdateResult,
  AdminBatchJobRun,
  AdminRunRequest,
  AdminRunAccepted,
  ActiveNotice,
  AdminNotice,
  AdminLiveStats,
  AdminNoticeInput,
  FunFeatureFlag,
  FunFeatureFlags,
  TempleStatus,
  VoteCalendar,
  VoteCalendarDay,
  VoteCandidates,
  VoteScheduleInput,
  FunPlayerMe,
  FunTransfer,
  VoteDirection,
  VoteRanking,
  VoteResults,
  VoteToday,
  SiteSession,
} from './types';



const api = axios.create({
  baseURL: '/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

// ==========================================
// 사이트 로그인 (TODO 133): 토큰은 HttpOnly 쿠키라 여기서 읽거나 보관하지 않는다
// ==========================================
export const getSiteSession = async (signal?: AbortSignal): Promise<SiteSession> => {
  const { data } = await api.get<SiteSession>('/session', { signal });
  return data;
};

export const siteLogin = async (password: string): Promise<SiteSession> => {
  const { data } = await api.post<SiteSession>('/session/login', { password });
  return data;
};

let siteUnauthorizedHandler: (() => void) | null = null;

/** 지표 화면이 열려 있는 동안 로그인이 풀렸을 수 있으면 부름 (SiteGate). 관리자 API 는 관리자 화면이 따로 처리 */
export const setSiteUnauthorizedHandler = (handler: (() => void) | null) => {
  siteUnauthorizedHandler = handler;
};

api.interceptors.response.use(undefined, (err: unknown) => {
  if (isUnauthorizedError(err) && !isLoginCheckExempt(err)) siteUnauthorizedHandler?.();
  return Promise.reject(err);
});

// 관리자 API 와 로그인 자체의 401 은 사이트 로그인이 풀린 것이 아님
const isLoginCheckExempt = (err: unknown): boolean =>
  axios.isAxiosError(err) && /^\/(admin|session)(\/|$)/.test(err.config?.url ?? '');

export const getIndexCandles = async (
  startDate: string,
  endDate: string,
  indexCode = 'KOSPI',
  periodType = 'D'
): Promise<MarketIndexCandle[]> => {
  const { data } = await api.get<MarketIndexCandle[]>('/market/index-candles', {
    params: {
      start_date: startDate,
      end_date: endDate,
      index_code: indexCode,
      period_type: periodType,
    },
  });
  return data;
};

export const getInvestorNet = async (
  startDate: string,
  endDate: string,
  marketType = 'KOSPI',
  investorType = 'ALL',
  periodType = 'D'
): Promise<InvestorNetDailyItem[]> => {
  const { data } = await api.get<InvestorNetDailyItem[]>('/market/investor-net', {
    params: {
      start_date: startDate,
      end_date: endDate,
      market_type: marketType,
      investor_type: investorType,
      period_type: periodType,
    },
  });
  return data;
};

export const getInvestorNetCumulative = async (
  startDate: string,
  endDate: string,
  marketType = 'KOSPI',
  periodType: 'D' | 'W' = 'D'
): Promise<InvestorNetCumulativeItem[]> => {
  const { data } = await api.get<InvestorNetCumulativeItem[]>('/market/investor-net-cumulative', {
    params: {
      start_date: startDate,
      end_date: endDate,
      market_type: marketType,
      period_type: periodType,
    },
  });
  return data;
};

export const getInvestorDailyNet = async (
  marketType = 'KOSPI',
  dt?: string
): Promise<InvestorDailyNetResponse> => {
  const { data } = await api.get<InvestorDailyNetResponse>('/market/investor-daily-net', {
    params: {
      market_type: marketType,
      dt,
    },
  });
  return data;
};

export const getMacroIndicators = async (
  startDate: string,
  endDate: string,
  symbol = 'US10Y',
  periodType = 'D'
): Promise<MacroIndicatorItem[]> => {
  const { data } = await api.get<MacroIndicatorItem[]>('/market/macro-indicators', {
    params: {
      start_date: startDate,
      end_date: endDate,
      symbol,
      period_type: periodType,
    },
  });
  return data;
};

export const getTrackedStocks = async (): Promise<TrackedStock[]> => {
  const { data } = await api.get<TrackedStock[]>('/stocks');
  return data;
};

/** 미국 종목 찾기 (NASDAQ·NYSE·AMEX, 티커·영문 이름). 수집 대상이 아니어도 TradingView 차트로 보여 줌 (TODO 027) */
export const searchUsStocks = async (q: string, signal?: AbortSignal, limit = 8): Promise<UsStockSearchResult> => {
  const { data } = await api.get<UsStockSearchResult>('/stocks/search', { params: { q, limit }, signal });
  return data;
};

/** 미국 종목 현재가 (TODO 104, 최대 40개). 목록에 없거나 아직 값이 없는 종목은 빠짐 */
export const getUsQuotes = async (symbols: string[], signal?: AbortSignal): Promise<UsQuote[]> => {
  const { data } = await api.get<UsQuote[]>('/stocks/us-quotes', { params: { symbols: symbols.join(',') }, signal });
  return data;
};

export const getStockCandles = async (
  startDate: string,
  endDate: string,
  stockCode: string,
  periodType = 'D',
  source: 'ALL' | 'KRX' = 'ALL'
): Promise<StockCandle[]> => {
  const { data } = await api.get<StockCandle[]>('/stocks/candles', {
    params: {
      start_date: startDate,
      end_date: endDate,
      stock_code: stockCode,
      period_type: periodType,
      source,
    },
  });
  return data;
};

export const getStockDailyTrends = async (
  stockCode: string,
  startDate: string,
  endDate: string
): Promise<StockDailyTrend[]> => {
  const { data } = await api.get<StockDailyTrend[]>(`/stocks/${encodeURIComponent(stockCode)}/daily-trends`, {
    params: { start_date: startDate, end_date: endDate },
  });
  return data;
};

export const getPolicyRates = async (
  startDate: string,
  endDate: string
): Promise<PolicyRatesResponse> => {
  const { data } = await api.get<PolicyRatesResponse>('/market/policy-rates', {
    params: {
      start_date: startDate,
      end_date: endDate,
    },
  });
  return data;
};

// ==========================================
// 사용자 정의 지표 (공개)
// ==========================================
export const getCustomIndicatorCandles = async (
  startDate: string,
  endDate: string,
  code: string,
  periodType = 'D'
): Promise<CustomIndicatorCandle[]> => {
  const { data } = await api.get<CustomIndicatorCandle[]>(
    `/custom-indicators/${encodeURIComponent(code)}/candles`,
    {
      params: {
        start_date: startDate,
        end_date: endDate,
        period_type: periodType,
      },
    }
  );
  return data;
};

// ==========================================
// 관리자 (Authorization: Bearer 토큰. 토큰 보관은 관리자 화면이 담당)
// ==========================================
// 서버가 보낸 오류 메시지(detail) 추출. FastAPI 422는 detail이 배열이라 첫 항목 msg 사용
export const getApiErrorMessage = (err: unknown, fallback: string): string => {
  if (axios.isAxiosError(err)) {
    const detail: unknown = err.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail.length > 0 && typeof detail[0]?.msg === 'string') {
      return detail[0].msg;
    }
    if (err.response?.status) return `${fallback} (HTTP ${err.response.status})`;
  }
  return fallback;
};

export const isUnauthorizedError = (err: unknown): boolean =>
  axios.isAxiosError(err) && err.response?.status === 401;

let adminToken: string | null = null;

export const setAdminToken = (token: string | null) => {
  adminToken = token;
};

const adminConfig = () => ({
  headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {},
});

const indicatorPath = (code: string) => `/admin/custom-indicators/${encodeURIComponent(code)}`;

export const adminLogin = async (password: string): Promise<AdminToken> => {
  const { data } = await api.post<AdminToken>('/admin/login', { password });
  return data;
};

export const adminMe = async (): Promise<AdminMe> => {
  const { data } = await api.get<AdminMe>('/admin/me', adminConfig());
  return data;
};

export const adminListCustomIndicators = async (): Promise<CustomIndicator[]> => {
  const { data } = await api.get<CustomIndicator[]>('/admin/custom-indicators', adminConfig());
  return data;
};

export const adminGetCustomIndicator = async (code: string): Promise<CustomIndicatorDetail> => {
  const { data } = await api.get<CustomIndicatorDetail>(indicatorPath(code), adminConfig());
  return data;
};

export const adminPreviewCustomIndicator = async (sqlText: string): Promise<CustomIndicatorPreview> => {
  const { data } = await api.post<CustomIndicatorPreview>(
    '/admin/custom-indicators/preview',
    { sql_text: sqlText },
    adminConfig()
  );
  return data;
};

export const adminCreateCustomIndicator = async (
  input: CustomIndicatorCreateInput
): Promise<CustomIndicatorDetail> => {
  const { data } = await api.post<CustomIndicatorDetail>('/admin/custom-indicators', input, adminConfig());
  return data;
};

export const adminUpdateCustomIndicator = async (
  code: string,
  input: CustomIndicatorInput
): Promise<CustomIndicatorDetail> => {
  const { data } = await api.put<CustomIndicatorDetail>(indicatorPath(code), input, adminConfig());
  return data;
};

export const adminDeleteCustomIndicator = async (code: string): Promise<void> => {
  await api.delete(indicatorPath(code), adminConfig());
};

export const adminRecomputeCustomIndicator = async (code: string): Promise<RunRequestAccepted> => {
  const { data } = await api.post<RunRequestAccepted>(`${indicatorPath(code)}/recompute`, null, adminConfig());
  return data;
};

export const adminGetDbSchema = async (): Promise<DbSchemaResponse> => {
  const { data } = await api.get<DbSchemaResponse>('/admin/db-schema', adminConfig());
  return data;
};

// --- 관리자: 메뉴 편집 ---
export const adminGetMenu = async (): Promise<AdminMenuCategory[]> => {
  const { data } = await api.get<AdminMenuCategory[]>('/admin/menu', adminConfig());
  return data;
};

export const adminUpdateMenuCategory = async (
  categoryCode: string,
  input: { category_name: string; is_active: boolean }
): Promise<void> => {
  await api.put(`/admin/menu/categories/${encodeURIComponent(categoryCode)}`, input, adminConfig());
};

export const adminUpdateMenuItem = async (
  itemCode: string,
  // category_code: 사용자 지표 항목만 다른 카테고리로 옮길 수 있음 (생략하면 그대로)
  input: { item_name: string; is_active: boolean; category_code?: string }
): Promise<void> => {
  await api.put(`/admin/menu/items/${encodeURIComponent(itemCode)}`, input, adminConfig());
};

// 데이터를 메뉴 항목으로 추가 (데이터당 1개, 카테고리 맨 아래에 보이기 상태로)
// custom_indicator_code(사용자 지표) 또는 macro_symbol(거시 지표, 거시 경제 카테고리만) 중 하나
export const adminCreateMenuItem = async (input: {
  category_code: string;
  custom_indicator_code?: string;
  macro_symbol?: string;
  index_code?: string; // 시장 지수 (시장 지수 카테고리만)
  item_name: string;
  is_active?: boolean; // false 면 메뉴에 넣되 숨김 (기본 true, TODO 031)
}): Promise<AdminMenuItem> => {
  const { data } = await api.post<AdminMenuItem>('/admin/menu/items', input, adminConfig());
  return data;
};

// 사용자 지표 메뉴 항목 삭제 (지표는 남음)
export const adminDeleteMenuItem = async (itemCode: string): Promise<void> => {
  await api.delete(`/admin/menu/items/${encodeURIComponent(itemCode)}`, adminConfig());
};

export const adminReorderMenuCategories = async (categoryCodes: string[]): Promise<void> => {
  await api.put('/admin/menu/categories-order', { category_codes: categoryCodes }, adminConfig());
};

export const adminReorderMenuItems = async (categoryCode: string, itemCodes: string[]): Promise<void> => {
  await api.put(
    `/admin/menu/categories/${encodeURIComponent(categoryCode)}/items-order`,
    { item_codes: itemCodes },
    adminConfig()
  );
};

// --- 관리자: 수집 대상 ---
const stockPath = (code: string) => `/admin/targets/stocks/${encodeURIComponent(code)}`;

export const adminListStocks = async (): Promise<AdminTrackedStock[]> => {
  const { data } = await api.get<AdminTrackedStock[]>('/admin/targets/stocks', adminConfig());
  return data;
};

export const adminCreateStock = async (input: {
  stock_code: string;
  stock_name: string;
  market: string;
}): Promise<AdminTrackedStock> => {
  const { data } = await api.post<AdminTrackedStock>('/admin/targets/stocks', input, adminConfig());
  return data;
};

export const adminUpdateStock = async (
  code: string,
  input: { stock_name: string; market: string; is_active: boolean }
): Promise<AdminTrackedStock> => {
  const { data } = await api.put<AdminTrackedStock>(stockPath(code), input, adminConfig());
  return data;
};

export const adminDeleteStock = async (code: string): Promise<void> => {
  await api.delete(stockPath(code), adminConfig());
};

// range 를 주면 그 구간만 수집 (없으면 기본 개수)
export const adminBackfillStock = async (code: string, range?: InitDateRange): Promise<AdminRunAccepted> => {
  const { data } = await api.post<AdminRunAccepted>(`${stockPath(code)}/backfill`, range ?? null, adminConfig());
  return data;
};

export const adminListMacroConfigs = async (): Promise<AdminMacroConfig[]> => {
  const { data } = await api.get<AdminMacroConfig[]>('/admin/targets/macro', adminConfig());
  return data;
};

export const adminUpdateMacroConfig = async (
  symbol: string,
  input: { series_id: string; name: string; unit: string; is_active: boolean }
): Promise<AdminMacroConfig> => {
  const { data } = await api.put<AdminMacroConfig>(
    `/admin/targets/macro/${encodeURIComponent(symbol)}`,
    input,
    adminConfig()
  );
  return data;
};

// 거시 지표 추가 (Yahoo → sync_yahoo_macro, FRED → sync_fred_macro 가 수집)
export const adminCreateMacroConfig = async (input: {
  provider?: string;
  symbol: string;
  series_id: string;
  name: string;
  unit: string;
}): Promise<AdminMacroConfig> => {
  const { data } = await api.post<AdminMacroConfig>('/admin/targets/macro', input, adminConfig());
  return data;
};

// 관리자가 추가한 Yahoo 지표 삭제 (모은 데이터는 남음, 메뉴에 연결돼 있으면 409)
export const adminDeleteMacroConfig = async (symbol: string): Promise<void> => {
  await api.delete(`/admin/targets/macro/${encodeURIComponent(symbol)}`, adminConfig());
};

// 토스 시장 지수 추가 (기존 지수 배치 sync_market_indices 가 수집)
export const adminCreateIndex = async (indexName: string): Promise<AdminMarketIndexConfig> => {
  const { data } = await api.post<AdminMarketIndexConfig>('/admin/targets/indices', { index_name: indexName }, adminConfig());
  return data;
};

// 관리자가 추가한 지수 삭제 (모은 데이터는 남음, 메뉴에 연결돼 있으면 409)
export const adminDeleteIndex = async (indexCode: string): Promise<void> => {
  await api.delete(`/admin/targets/indices/${encodeURIComponent(indexCode)}`, adminConfig());
};

// '수집 대상 추가' 폼의 출처별 입력 규칙
export const adminListTargetSources = async (): Promise<SourceForm[]> => {
  const { data } = await api.get<SourceForm[]>('/admin/targets/sources', adminConfig());
  return data;
};

// 수집 가능 목록 (드롭다운, 숨긴 항목 포함, collected: 이미 수집 대상에 있음)
export const adminListSourceCatalog = async (provider?: string): Promise<SourceCatalogItem[]> => {
  const { data } = await api.get<SourceCatalogItem[]>('/admin/target-catalog', { ...adminConfig(), params: provider ? { provider } : undefined });
  return data;
};

// 목록에 없는 코드를 직접 등록 (드롭다운에 바로 나옴, 중복이면 409)
export const adminCreateSourceCatalogItem = async (input: SourceCatalogInput): Promise<SourceCatalogItem> => {
  const { data } = await api.post<SourceCatalogItem>('/admin/target-catalog', input, adminConfig());
  return data;
};

const catalogPath = (provider: string, code: string) =>
  `/admin/target-catalog/${encodeURIComponent(provider)}/${encodeURIComponent(code)}`;

// 이름·분류·단위·숨김 수정
export const adminUpdateSourceCatalogItem = async (provider: string, code: string, input: SourceCatalogUpdate): Promise<SourceCatalogItem> => {
  const { data } = await api.put<SourceCatalogItem>(catalogPath(provider, code), input, adminConfig());
  return data;
};

// 관리자가 등록한 항목만 삭제 (기본 목록은 409, 숨기기 사용)
export const adminDeleteSourceCatalogItem = async (provider: string, code: string): Promise<void> => {
  await api.delete(catalogPath(provider, code), adminConfig());
};

// 저장 전 미리보기 요청 (워커가 외부 API를 조회만 함, 결과는 getBatchRunRequest 의 result)
export const adminPreviewTarget = async (provider: string, code: string): Promise<AdminRunAccepted> => {
  const { data } = await api.post<AdminRunAccepted>('/admin/targets/preview', { provider, code }, adminConfig());
  return data;
};

// 관심 종목 확인 요청 (워커가 종목 목록·시세 출처를 조회, 저장하지 않음). 결과는 getBatchRunRequest 의 result (StockPreviewResult)
export const adminPreviewStock = async (stockCode: string): Promise<AdminRunAccepted> => {
  const { data } = await api.post<AdminRunAccepted>('/admin/targets/stocks/preview', { stock_code: stockCode }, adminConfig());
  return data;
};

// 관심 종목 추가: 이름·코드 일부로 종목 목록 찾기 (DB 조회라 바로 응답). signal 로 이전 요청 취소
// 거시 경제 묶음 화면 (물가 지표 INFLATION · 고용 지표 EMPLOYMENT)
export const getMacroSeriesGroup = async (group: string, startDate: string, endDate: string): Promise<MacroSeriesGroupResponse> => {
  const { data } = await api.get<MacroSeriesGroupResponse>('/market/macro-series-group', { params: { group, start_date: startDate, end_date: endDate } });
  return data;
};

export const adminSearchStocks = async (q: string, signal?: AbortSignal, limit = 10): Promise<StockSearchResult> => {
  const { data } = await api.get<StockSearchResult>('/admin/targets/stocks/search', { ...adminConfig(), params: { q, limit }, signal });
  return data;
};

export const adminBackfillMacro = async (symbol: string, range?: InitDateRange): Promise<AdminRunAccepted> => {
  const { data } = await api.post<AdminRunAccepted>(
    `/admin/targets/macro/${encodeURIComponent(symbol)}/backfill`,
    range ?? null,
    adminConfig()
  );
  return data;
};

export const adminListIndices = async (): Promise<AdminMarketIndexConfig[]> => {
  const { data } = await api.get<AdminMarketIndexConfig[]>('/admin/targets/indices', adminConfig());
  return data;
};

export const adminUpdateIndex = async (indexCode: string, isActive: boolean): Promise<AdminMarketIndexConfig> => {
  const { data } = await api.put<AdminMarketIndexConfig>(
    `/admin/targets/indices/${encodeURIComponent(indexCode)}`,
    { is_active: isActive },
    adminConfig()
  );
  return data;
};

// --- 관리자: 배치 관리 ---
// 데이터 카탈로그: 데이터마다 출처(외부 API)·수집 배치·최신 날짜·연결 메뉴·경고 (읽기 전용)
export const adminGetDataCatalog = async (): Promise<AdminDataCatalog> => {
  const { data } = await api.get<AdminDataCatalog>('/admin/data-catalog', adminConfig());
  return data;
};

export const adminListSchedules = async (): Promise<AdminBatchSchedule[]> => {
  const { data } = await api.get<AdminBatchSchedule[]>('/admin/batch/schedules', adminConfig());
  return data;
};

export const adminUpdateSchedule = async (
  jobId: string,
  input: { day_of_week: string; hour: string; minute: string; is_enabled: boolean }
): Promise<AdminBatchScheduleUpdateResult> => {
  const { data } = await api.put<AdminBatchScheduleUpdateResult>(
    `/admin/batch/schedules/${encodeURIComponent(jobId)}`,
    input,
    adminConfig()
  );
  return data;
};

export const adminRunJob = async (jobId: string): Promise<AdminRunAccepted> => {
  const { data } = await api.post<AdminRunAccepted>(
    `/admin/batch/schedules/${encodeURIComponent(jobId)}/run`,
    null,
    adminConfig()
  );
  return data;
};

export const adminReloadSchedules = async (): Promise<AdminRunAccepted> => {
  const { data } = await api.post<AdminRunAccepted>('/admin/batch/reload', null, adminConfig());
  return data;
};

export const adminRunInit = async (task: string, stockCode?: string, range?: InitDateRange): Promise<AdminRunAccepted> => {
  const { data } = await api.post<AdminRunAccepted>(
    '/admin/batch/init',
    { task, stock_code: stockCode || null, ...range },
    adminConfig()
  );
  return data;
};

// 과거 데이터 기본 수집 기간 (년) 조회·변경
export const adminGetInitPeriod = async (): Promise<AdminInitPeriod> => {
  const { data } = await api.get<AdminInitPeriod>('/admin/batch/init-period', adminConfig());
  return data;
};

export const adminSetInitPeriod = async (years: number): Promise<AdminInitPeriod> => {
  const { data } = await api.put<AdminInitPeriod>('/admin/batch/init-period', { years }, adminConfig());
  return data;
};

export const adminListInitTasks = async (): Promise<string[]> => {
  const { data } = await api.get<string[]>('/admin/batch/init-tasks', adminConfig());
  return data;
};

export const adminListRunRequests = async (limit = 30): Promise<AdminRunRequest[]> => {
  const { data } = await api.get<AdminRunRequest[]>('/admin/batch/run-requests', {
    ...adminConfig(),
    params: { limit },
  });
  return data;
};

/** 실행 요청 1건의 처리 상태·결과 (미리보기·재계산을 기다릴 때 반복 조회) */
export const adminGetRunRequest = async (requestId: string): Promise<BatchRunRequestStatus> => {
  const { data } = await api.get<BatchRunRequestStatus>(
    `/admin/batch/run-requests/${encodeURIComponent(requestId)}`,
    adminConfig()
  );
  return data;
};

export const adminListJobRuns = async (filter: {
  job_id?: string;
  status?: 'SUCCESS' | 'FAILED';
  limit?: number;
}): Promise<AdminBatchJobRun[]> => {
  const { data } = await api.get<AdminBatchJobRun[]>('/admin/batch/job-runs', {
    ...adminConfig(),
    params: { job_id: filter.job_id || undefined, status: filter.status || undefined, limit: filter.limit ?? 50 },
  });
  return data;
};

export default api;

// ==========================================
// 전체 공지 (TODO 056)
// ==========================================
export const getActiveNotice = async (signal?: AbortSignal): Promise<ActiveNotice | null> => {
  const { data } = await api.get<ActiveNotice | null>('/notices/active', { signal });
  return data ?? null;
};

// 방문 통계 (TODO 118)
export const adminGetLiveStats = async (): Promise<AdminLiveStats> => {
  const { data } = await api.get<AdminLiveStats>('/admin/analytics/live', adminConfig());
  return data;
};

export const adminListNotices = async (): Promise<AdminNotice[]> => {
  const { data } = await api.get<AdminNotice[]>('/admin/notices', adminConfig());
  return data;
};

export const adminCreateNotice = async (input: AdminNoticeInput): Promise<AdminNotice> => {
  const { data } = await api.post<AdminNotice>('/admin/notices', input, adminConfig());
  return data;
};

export const adminUpdateNotice = async (noticeId: number, input: AdminNoticeInput): Promise<AdminNotice> => {
  const { data } = await api.put<AdminNotice>(`/admin/notices/${noticeId}`, input, adminConfig());
  return data;
};

export const adminDeleteNotice = async (noticeId: number): Promise<void> => {
  await api.delete(`/admin/notices/${noticeId}`, adminConfig());
};

// ==========================================
// 오늘의 투표 (TODO 055): 로그인 없이 브라우저 열쇠(X-Player-Key)로 닉네임 구분
// ==========================================
const playerConfig = (key: string | null, signal?: AbortSignal) => ({
  headers: key ? { 'X-Player-Key': key } : {},
  signal,
});

export const funCreatePlayer = async (nickname: string, key: string): Promise<FunPlayerMe> => {
  const { data } = await api.post<FunPlayerMe>('/fun/players', { nickname, key });
  return data;
};

export const funGetMe = async (key: string, signal?: AbortSignal): Promise<FunPlayerMe> => {
  const { data } = await api.get<FunPlayerMe>('/fun/players/me', playerConfig(key, signal));
  return data;
};

export const funCreateTransfer = async (key: string): Promise<FunTransfer> => {
  const { data } = await api.post<FunTransfer>('/fun/players/transfer', null, playerConfig(key));
  return data;
};

export const funLinkDevice = async (token: string, key: string): Promise<FunPlayerMe> => {
  const { data } = await api.post<FunPlayerMe>('/fun/players/link', { token, key });
  return data;
};

export const funGetToday = async (key: string | null, signal?: AbortSignal): Promise<VoteToday> => {
  const { data } = await api.get<VoteToday>('/fun/votes/today', playerConfig(key, signal));
  return data;
};

export const funVote = async (key: string, questionId: number, direction: VoteDirection): Promise<VoteToday> => {
  const { data } = await api.post<VoteToday>('/fun/votes', { question_id: questionId, direction }, playerConfig(key));
  return data;
};

export const funGetResults = async (key: string | null, limit = 7, signal?: AbortSignal): Promise<VoteResults> => {
  const { data } = await api.get<VoteResults>('/fun/votes/results', { ...playerConfig(key, signal), params: { limit } });
  return data;
};

export const funGetRanking = async (limit = 20, signal?: AbortSignal): Promise<VoteRanking> => {
  const { data } = await api.get<VoteRanking>('/fun/votes/ranking', { params: { limit }, signal });
  return data;
};

// 공개 기능 스위치 (TEMPLE·TEMPLE_CHAT). 행이 없으면 켜짐
export const getPublicFunFeature = async (code: 'TEMPLE' | 'TEMPLE_CHAT', signal?: AbortSignal): Promise<FunFeatureFlag> => {
  const { data } = await api.get<FunFeatureFlag>(`/fun/features/${code}`, { signal });
  return data;
};

// ---------- 관리자: 오늘의 투표 (TODO 057) ----------
export const adminGetFunFeatures = async (): Promise<FunFeatureFlags> => {
  const { data } = await api.get<FunFeatureFlags>('/admin/fun/features', adminConfig());
  return data;
};

export const adminSetVoteFeature = async (isEnabled: boolean): Promise<FunFeatureFlag> => {
  const { data } = await api.put<FunFeatureFlag>('/admin/fun/features/VOTE', { is_enabled: isEnabled }, adminConfig());
  return data;
};

// 주식 기도원 켜기/끄기 (TODO 065). 메뉴도 같이 켜고 끔. 실시간 서버는 30초 안에 새 입장을 막음
export const adminSetTempleFeature = async (isEnabled: boolean): Promise<FunFeatureFlag> => {
  const { data } = await api.put<FunFeatureFlag>('/admin/fun/features/TEMPLE', { is_enabled: isEnabled }, adminConfig());
  return data;
};

// 기도원 채팅 켜기/끄기 (TODO 093). 메뉴는 그대로. 실시간 서버가 30초 안에 채팅을 막고, 화면에서 채팅 창·버튼·안내가 모두 사라짐
export const adminSetTempleChatFeature = async (isEnabled: boolean): Promise<FunFeatureFlag> => {
  const { data } = await api.put<FunFeatureFlag>('/admin/fun/features/TEMPLE_CHAT', { is_enabled: isEnabled }, adminConfig());
  return data;
};

// 기도원 봇 켜기/끄기 (TODO 119). 메뉴는 그대로. 실시간 서버가 30초 안에 1관에 봇 15~20명을 넣거나 모두 내보냄
export const adminSetTempleBotsFeature = async (isEnabled: boolean): Promise<FunFeatureFlag> => {
  const { data } = await api.put<FunFeatureFlag>('/admin/fun/features/TEMPLE_BOTS', { is_enabled: isEnabled }, adminConfig());
  return data;
};

// 주식 기도원 인원 (TODO 066, 101 세계 하나: total·waiting·instances·zones). 실시간 서버(Rust)의 절대 주소라 baseURL 을 쓰지 않음
export const getTempleStatus = async (url: string, signal?: AbortSignal): Promise<TempleStatus> => {
  const { data } = await api.get<TempleStatus>(url, { signal, timeout: 5000 });
  return data;
};

export const adminGetVoteCandidates = async (): Promise<VoteCandidates> => {
  const { data } = await api.get<VoteCandidates>('/admin/fun/vote-candidates', adminConfig());
  return data;
};

export const adminGetVoteCalendar = async (month: string): Promise<VoteCalendar> => {
  const { data } = await api.get<VoteCalendar>('/admin/fun/vote-calendar', { ...adminConfig(), params: { month } });
  return data;
};

export const adminSetVoteSchedule = async (date: string, input: VoteScheduleInput): Promise<VoteCalendarDay> => {
  const { data } = await api.put<VoteCalendarDay>(`/admin/fun/vote-schedule/${date}`, input, adminConfig());
  return data;
};

export const adminDeleteVoteSchedule = async (date: string): Promise<void> => {
  await api.delete(`/admin/fun/vote-schedule/${date}`, adminConfig());
};
