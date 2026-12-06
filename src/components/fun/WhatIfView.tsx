// '그때 샀더라면' 계산기 화면 (TODO 053): 자산·산 날짜·금액 → 지금 가치, 수익률, 같은 돈을 금·달러·예금에 넣었을 때와 비교
// 입력값은 주소(?asset=&date=&amount=)에 담겨 링크로 공유할 수 있다. 미국 자산·금은 그날 원/달러 종가로 원화 환산
import React, { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { Calculator, Check, Link2 } from 'lucide-react';
import { getIndexCandles, getMacroIndicators, getStockCandles, getTrackedStocks } from '../../api/client';
import { LoadingSpinner } from '../common/LoadingSpinner';
import {
  BASE_ASSETS,
  DEFAULT_ASSET_KEY,
  MAX_AMOUNT,
  buildWhatIfQuery,
  cleanSeries,
  computeWhatIf,
  depositValue,
  isoToYmd,
  parseWhatIfQuery,
  stockAssetKey,
  toKrw,
  valueOverSamePeriod,
  ymdToIso,
  type PricePoint,
  type WhatIfAsset,
} from './whatIfModel';

// 전체 기간을 한 번에 받는다 (일봉 수천 개 수준)
const FULL_START = '19900101';
const AMOUNT_PRESETS = [1_000_000, 10_000_000, 100_000_000];

const won = (v: number) => `${Math.round(v).toLocaleString('ko-KR')}원`;
const shortWon = (v: number) => {
  const abs = Math.abs(v);
  if (abs >= 100_000_000) return `${(v / 100_000_000).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}억 원`;
  if (abs >= 10_000) return `${Math.round(v / 10_000).toLocaleString('ko-KR')}만 원`;
  return won(v);
};
const pct = (v: number) => `${v > 0 ? '+' : ''}${v.toLocaleString('ko-KR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`;
const toneOf = (v: number) => (v > 0 ? 'text-red-600 dark:text-red-400' : v < 0 ? 'text-blue-600 dark:text-blue-400' : 'text-muted');
const yearsText = (days: number) => {
  const y = Math.floor(days / 365.25);
  const m = Math.floor((days - y * 365.25) / 30.44);
  if (y === 0) return m === 0 ? `${days}일` : `${m}개월`;
  return m === 0 ? `${y}년` : `${y}년 ${m}개월`;
};

async function fetchSeries(asset: WhatIfAsset, end: string): Promise<PricePoint[]> {
  if (asset.kind === 'INDEX') return cleanSeries(await getIndexCandles(FULL_START, end, asset.code, 'D'));
  if (asset.kind === 'MACRO') return cleanSeries(await getMacroIndicators(FULL_START, end, asset.code, 'D'));
  return cleanSeries(await getStockCandles(FULL_START, end, asset.code, 'D'));
}

// 평가금액 선 그래프 (원금 기준선 점선). 굴곡 보정 없이 직선으로 잇는다
const ValueChart: React.FC<{ values: PricePoint[]; amount: number }> = ({ values, amount }) => {
  const W = 600;
  const H = 180;
  const PAD = 8;
  const nums = values.map((v) => v.close);
  const min = Math.min(amount, ...nums);
  const max = Math.max(amount, ...nums);
  const range = max - min || 1;
  const y = (v: number) => H - PAD - ((v - min) / range) * (H - PAD * 2);
  const step = values.length > 1 ? W / (values.length - 1) : W;
  // 점이 너무 많으면 솎아서 그림
  const every = Math.max(1, Math.floor(values.length / 600));
  const d = values
    .map((p, i) => ({ p, i }))
    .filter(({ i }) => i % every === 0 || i === values.length - 1)
    .map(({ p, i }) => `${(i * step).toFixed(1)},${y(p.close).toFixed(1)}`)
    .join(' L ');
  const up = nums[nums.length - 1] >= amount;
  const first = values[0];
  const last = values[values.length - 1];
  return (
    <figure className="space-y-1">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-44 sm:h-52" role="img" aria-label="날짜별 평가금액 그래프">
        <line x1={0} x2={W} y1={y(amount)} y2={y(amount)} stroke="currentColor" className="text-subtle" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        <path d={`M ${d}`} fill="none" stroke={up ? '#f43f5e' : '#3b82f6'} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <figcaption className="flex justify-between text-[11px] text-muted num">
        <span>{ymdToIso(first.date)}</span>
        <span>점선 = 원금 {shortWon(amount)} · 최고 {shortWon(Math.max(...nums))}</span>
        <span>{ymdToIso(last.date)}</span>
      </figcaption>
    </figure>
  );
};

export const WhatIfView: React.FC = () => {
  // 처음 값은 주소에서 (렌더 중 한 번만 읽음)
  const [initial] = useState(() => parseWhatIfQuery(window.location.search));
  const [assetKey, setAssetKey] = useState(initial.asset);
  const [dateIso, setDateIso] = useState(initial.date ?? dayjs().subtract(3, 'year').format('YYYY-MM-DD'));
  const [amountText, setAmountText] = useState(String(initial.amount));
  const [rateText, setRateText] = useState(String(initial.rate));
  const [copied, setCopied] = useState(false);

  const [stockAssets, setStockAssets] = useState<WhatIfAsset[]>([]);
  const [fx, setFx] = useState<PricePoint[] | null>(null);
  const [gold, setGold] = useState<PricePoint[] | null>(null);
  const [baseError, setBaseError] = useState<string | null>(null);
  const [series, setSeries] = useState<{ key: string; points: PricePoint[] } | null>(null);
  const [seriesError, setSeriesError] = useState<string | null>(null);

  const today = useMemo(() => dayjs().format('YYYYMMDD'), []);

  // 환율·금(비교·환산용)과 국내 추적 종목 목록: 처음 한 번
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getMacroIndicators(FULL_START, today, 'USDKRW', 'D'),
      getMacroIndicators(FULL_START, today, 'GOLD', 'D'),
      getTrackedStocks(),
    ])
      .then(([fxRows, goldRows, stocks]) => {
        if (cancelled) return;
        setFx(cleanSeries(fxRows));
        setGold(cleanSeries(goldRows));
        setStockAssets(
          stocks
            .filter((s) => s.is_active && /^\d{6}$/.test(s.stock_code))
            .map((s) => ({ key: stockAssetKey(s.stock_code), label: s.stock_name, kind: 'STOCK' as const, code: s.stock_code, currency: 'KRW' as const })),
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('계산기 기본 데이터를 불러오지 못했습니다:', err);
        setBaseError('환율·금 데이터를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
      });
    return () => {
      cancelled = true;
    };
  }, [today]);

  const assets = useMemo(() => [...BASE_ASSETS, ...stockAssets], [stockAssets]);
  // 고정 자산은 같은 객체라 종목 목록이 늦게 와도 다시 받지 않음
  const asset = useMemo(() => assets.find((a) => a.key === assetKey) ?? null, [assets, assetKey]);
  // 주소의 종목이 목록에 없으면(목록을 받은 뒤) 기본 자산으로
  const unknownAsset = !asset && (stockAssets.length > 0 || !assetKey.startsWith('STOCK_'));

  // 고른 자산의 일봉
  useEffect(() => {
    if (!asset) return;
    let cancelled = false;
    setSeriesError(null);
    fetchSeries(asset, today)
      .then((points) => {
        if (!cancelled) setSeries({ key: asset.key, points });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('가격 데이터를 불러오지 못했습니다:', err);
        setSeriesError('가격 데이터를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
      });
    return () => {
      cancelled = true;
    };
  }, [asset, today]);

  const amount = Number(amountText.replace(/[^\d]/g, ''));
  const amountValid = Number.isFinite(amount) && amount > 0 && amount <= MAX_AMOUNT;
  const rate = Number(rateText);
  const rateValid = rateText.trim() !== '' && Number.isFinite(rate) && rate >= 0 && rate <= 30;

  // 원화 가격 목록 (달러 자산은 환율이 와야 계산)
  const krwSeries = useMemo(() => {
    if (!asset || !series || series.key !== asset.key) return null;
    if (asset.currency === 'KRW') return series.points;
    return fx ? toKrw(series.points, fx) : null;
  }, [asset, series, fx]);

  const outcome = useMemo(() => {
    if (!krwSeries || !amountValid) return null;
    return computeWhatIf(krwSeries, isoToYmd(dateIso), amount);
  }, [krwSeries, dateIso, amount, amountValid]);

  const comparisons = useMemo(() => {
    if (!outcome?.ok || !asset) return [];
    const r = outcome.result;
    const goldKrw = gold && fx ? toKrw(gold, fx) : null;
    // 고른 자산과 같은 비교 줄(금을 골랐을 때 금 등)은 뺀다. 그 기간 데이터가 없으면 '데이터 없음'
    const rows: { label: string; value: number | null; mine?: boolean }[] = [{ label: asset.label, value: r.finalValue, mine: true }];
    if (asset.key !== 'GOLD') rows.push({ label: '금', value: goldKrw ? valueOverSamePeriod(goldKrw, r.buyDate, r.lastDate, amount) : null });
    if (asset.key !== 'USD') rows.push({ label: '달러', value: fx ? valueOverSamePeriod(fx, r.buyDate, r.lastDate, amount) : null });
    if (rateValid) rows.push({ label: `예금 (연 ${rate}%)`, value: depositValue(amount, rate, r.days) });
    return rows;
  }, [outcome, asset, gold, fx, amount, rate, rateValid]);

  // 입력이 바뀌면 주소도 맞춤 (뒤로 가기 기록은 남기지 않음)
  const query = buildWhatIfQuery({ asset: asset?.key ?? DEFAULT_ASSET_KEY, date: dateIso, amount: amountValid ? amount : 1_000_000, rate: rateValid ? rate : 3 });
  useEffect(() => {
    try {
      if (window.location.search !== query) window.history.replaceState(window.history.state, '', `${window.location.pathname}${query}`);
    } catch (err) {
      console.error('주소를 바꾸지 못했습니다:', err);
    }
  }, [query]);

  const copyLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}${query}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('링크를 복사하지 못했습니다:', err);
      window.prompt('이 링크를 복사하세요', url);
    }
  };

  const loading = !!asset && !seriesError && (!series || series.key !== asset.key || (asset.currency === 'USD' && !fx && !baseError));
  const maxCompare = Math.max(amount, ...comparisons.map((c) => c.value ?? 0));
  const firstAvailable = krwSeries && krwSeries.length > 0 ? ymdToIso(krwSeries[0].date) : undefined;
  const lastAvailable = krwSeries && krwSeries.length > 1 ? ymdToIso(krwSeries[krwSeries.length - 2].date) : undefined;

  const FIELD = 'w-full h-12 sm:h-10 px-3 rounded-input border border-hairline bg-canvas text-ink text-base sm:text-sm outline-none focus:border-ink';
  const LABEL = 'text-xs font-medium text-muted';

  return (
    <div className="w-full max-w-5xl mx-auto space-y-4">
      <header className="space-y-1">
        <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2">
          <Calculator className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" aria-hidden="true" />
          그때 샀더라면
        </h1>
        <p className="text-sm text-muted">그날 샀다면 지금 얼마일까요? 배당·수수료·세금은 빼고 종가로 계산합니다.</p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] items-start">
        {/* 입력 */}
        <section className="bg-surface border border-hairline rounded-panel p-4 space-y-4" aria-label="계산 조건">
          <label className="block space-y-1">
            <span className={LABEL}>무엇을</span>
            <select className={`${FIELD} cursor-pointer`} value={asset?.key ?? ''} onChange={(e) => setAssetKey(e.target.value)}>
              {!asset && <option value="">자산을 고르세요</option>}
              <optgroup label="지수">
                {BASE_ASSETS.filter((a) => a.kind === 'INDEX').map((a) => (
                  <option key={a.key} value={a.key}>{a.label}{a.currency === 'USD' ? ' (원화 환산)' : ''}</option>
                ))}
              </optgroup>
              <optgroup label="금·달러">
                {BASE_ASSETS.filter((a) => a.kind === 'MACRO').map((a) => (
                  <option key={a.key} value={a.key}>{a.label}{a.currency === 'USD' ? ' (원화 환산)' : ''}</option>
                ))}
              </optgroup>
              {stockAssets.length > 0 && (
                <optgroup label="국내 종목">
                  {stockAssets.map((a) => (
                    <option key={a.key} value={a.key}>{a.label}</option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>

          <label className="block space-y-1">
            <span className={LABEL}>언제</span>
            <input type="date" className={FIELD} value={dateIso} min={firstAvailable} max={lastAvailable} onChange={(e) => e.target.value && setDateIso(e.target.value)} />
            {firstAvailable && <span className="block text-[11px] text-subtle">데이터: {firstAvailable}부터</span>}
          </label>

          <div className="space-y-1">
            <label className="block space-y-1">
              <span className={LABEL}>얼마나 (원)</span>
              <input
                inputMode="numeric"
                className={`${FIELD} num`}
                value={amountValid ? amount.toLocaleString('ko-KR') : amountText}
                onChange={(e) => setAmountText(e.target.value.replace(/[^\d]/g, '').slice(0, 13))}
                aria-invalid={!amountValid}
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {AMOUNT_PRESETS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setAmountText(String(v))}
                  className={`h-10 sm:h-8 px-3 rounded-pill border text-xs cursor-pointer ${amount === v ? 'border-ink bg-ink text-canvas' : 'border-hairline text-ink hover:border-ink'}`}
                >
                  {shortWon(v)}
                </button>
              ))}
            </div>
            {!amountValid && <p className="text-xs text-red-600 dark:text-red-400">1원 ~ 1조 원 사이로 넣어 주세요.</p>}
          </div>

          <label className="block space-y-1">
            <span className={LABEL}>예금 비교 금리 (연 %)</span>
            <input inputMode="decimal" className={`${FIELD} num`} value={rateText} onChange={(e) => setRateText(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))} aria-invalid={!rateValid} />
            {!rateValid && <span className="block text-xs text-red-600 dark:text-red-400">0 ~ 30 사이로 넣어 주세요.</span>}
          </label>
        </section>

        {/* 결과 */}
        <section className="bg-surface border border-hairline rounded-panel p-4 sm:p-5 space-y-5 min-w-0" aria-live="polite" aria-label="계산 결과">
          {baseError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{baseError}</p>}
          {unknownAsset ? (
            <p className="text-sm text-muted">주소의 자산을 찾지 못했습니다. 왼쪽에서 자산을 골라 주세요.</p>
          ) : seriesError ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">{seriesError}</p>
          ) : loading || !outcome ? (
            amountValid ? <LoadingSpinner message="가격 데이터를 불러오는 중입니다..." /> : <p className="text-sm text-muted">금액을 넣으면 계산합니다.</p>
          ) : !outcome.ok ? (
            <p className="text-sm text-muted">
              {outcome.reason === 'empty' && '데이터가 없습니다.'}
              {outcome.reason === 'before' && `이 자산은 ${ymdToIso(outcome.firstDate!)}부터 데이터가 있어요. 그 뒤 날짜를 골라 주세요.`}
              {(outcome.reason === 'after' || outcome.reason === 'today') && `마지막 데이터가 ${ymdToIso(outcome.lastDate!)}이라 계산할 기간이 없어요. 그 전 날짜를 골라 주세요.`}
            </p>
          ) : (
            (() => {
              const r = outcome.result;
              return (
                <>
                  <div className="space-y-1">
                    <p className="text-sm text-muted">
                      {ymdToIso(r.buyDate)}에 {asset?.label}을(를) {shortWon(amount)}어치 샀다면, {ymdToIso(r.lastDate)} 기준
                    </p>
                    <p className="font-display text-3xl sm:text-4xl font-semibold tracking-tight num break-words">{won(r.finalValue)}</p>
                    <p className={`text-base font-semibold num ${toneOf(r.returnPct)}`}>
                      {pct(r.returnPct)} ({r.profit >= 0 ? '+' : '-'}{won(Math.abs(r.profit))})
                    </p>
                    {r.buyDate !== isoToYmd(dateIso) && <p className="text-[11px] text-subtle">고른 날은 휴장이라 다음 거래일({ymdToIso(r.buyDate)}) 종가로 계산했어요.</p>}
                  </div>

                  <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { k: '보유 기간', v: yearsText(r.days), tone: 'text-ink' },
                      { k: '연평균', v: r.cagrPct === null ? '-' : pct(r.cagrPct), tone: r.cagrPct === null ? 'text-muted' : toneOf(r.cagrPct) },
                      { k: '최대 낙폭', v: pct(r.mddPct), tone: r.mddPct < 0 ? 'text-blue-600 dark:text-blue-400' : 'text-muted' },
                      { k: '산 가격', v: won(r.buyPrice), tone: 'text-ink' },
                    ].map((t) => (
                      <div key={t.k} className="rounded-md border border-hairline px-3 py-2 min-w-0">
                        <dt className="text-[11px] text-muted">{t.k}</dt>
                        <dd className={`text-sm font-semibold num truncate ${t.tone}`}>{t.v}</dd>
                      </div>
                    ))}
                  </dl>

                  <ValueChart values={r.values} amount={amount} />

                  <div className="space-y-2">
                    <h2 className="text-sm font-semibold">같은 돈을 다른 곳에 넣었다면</h2>
                    <ul className="space-y-2">
                      {comparisons.map((c) => (
                        <li key={c.label} className="grid grid-cols-[5.5rem_minmax(0,1fr)] sm:grid-cols-[7rem_minmax(0,1fr)_9rem] items-center gap-x-3 gap-y-1">
                          <span className={`text-xs truncate ${c.mine ? 'font-semibold text-ink' : 'text-muted'}`}>{c.label}</span>
                          <span className="h-3 rounded-pill bg-surface-soft overflow-hidden" aria-hidden="true">
                            {c.value !== null && (
                              <span
                                className={`block h-full rounded-pill ${c.mine ? 'bg-(--color-notion-blue)' : 'bg-subtle'}`}
                                style={{ width: `${Math.max(2, (c.value / maxCompare) * 100)}%` }}
                              />
                            )}
                          </span>
                          <span className={`col-start-2 sm:col-start-auto text-xs num sm:text-right ${c.value === null ? 'text-subtle' : toneOf(c.value - amount)}`}>
                            {c.value === null ? '데이터 없음' : `${shortWon(c.value)} (${pct((c.value / amount - 1) * 100)})`}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {asset?.currency === 'USD' && <p className="text-[11px] text-subtle">{asset.label}은(는) 그날 원/달러 종가로 원화로 바꿔 계산해서 환율 변화도 들어 있어요.</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={copyLink}
                      className="h-12 sm:h-10 px-5 inline-flex items-center gap-2 rounded-pill bg-(--color-notion-blue) hover:bg-(--color-notion-blue-active) text-white text-sm font-medium cursor-pointer"
                    >
                      {copied ? <Check className="w-4 h-4" /> : <Link2 className="w-4 h-4" />}
                      {copied ? '링크를 복사했어요' : '결과 링크 복사'}
                    </button>
                    <span className="text-[11px] text-subtle">과거 수익이 미래 수익을 보장하지 않습니다.</span>
                  </div>
                </>
              );
            })()
          )}
        </section>
      </div>
    </div>
  );
};
