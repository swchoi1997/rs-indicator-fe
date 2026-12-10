// 차트 러너 화면 (TODO 062 → 064): 지표·구간을 고르면 그 일봉이 진짜 3D 캔들이 되고, 개미를 움직여 마지막 캔들까지 올라간다.
// three.js 는 이 화면 묶음에만 들어가도록 App 에서 React.lazy 로 불러온다.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { ChartLine, Footprints, Play, RotateCcw, Timer, Trophy, X } from 'lucide-react';
import { getIndexCandles, getMacroIndicators } from '../../../api/client';
import type { ThemeMode } from '../../../types';
import { LoadingSpinner } from '../../common/LoadingSpinner';
import { isoToYmd, ymdToIso } from '../whatIfModel';
import {
  CUSTOM_LENGTH,
  RUNNER_ASSETS,
  availableWindows,
  buildCandles,
  cleanOhlc,
  customWindow,
  formatTime,
  isBetterRecord,
  maxClimbPct,
  namedWindow,
  windowSummary,
  type CandleMap3D,
  type OhlcPoint,
  type RunRecord,
  type RunnerAsset,
} from './runnerModel';
import { CLIMB_LIMIT } from './physics';
import { RunnerScene, type HudState } from './RunnerScene';
import { TouchControls } from './TouchControls';

const FULL_START = '19900101';
const BEST_KEY = 'runner_best_v2';
const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

interface RunnerMap {
  asset: RunnerAsset;
  windowLabel: string;
  points: OhlcPoint[];
  cmap: CandleMap3D;
  shifted: boolean;
}

interface Props {
  theme: ThemeMode;
  onNavigate: (category: string, item: string, symbol: string) => void;
}

const pct = (v: number) => `${v > 0 ? '+' : ''}${v.toLocaleString('ko-KR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}%`;
const toneOf = (v: number) => (v > 0 ? 'text-red-600 dark:text-red-400' : v < 0 ? 'text-blue-600 dark:text-blue-400' : 'text-muted');
const num = (v: number) => v.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
const bestKeyOf = (m: RunnerMap) => `${m.asset.key}:${m.points[0].date}:${m.points.length}`;

function readBest(key: string): RunRecord | null {
  try {
    const all = JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, RunRecord>;
    const r = all[key];
    return r && typeof r.timeMs === 'number' && typeof r.falls === 'number' ? r : null;
  } catch (err) {
    console.error('최고 기록을 읽지 못했습니다:', err);
    return null;
  }
}

function saveBest(key: string, rec: RunRecord) {
  try {
    const all = JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Record<string, RunRecord>;
    all[key] = rec;
    localStorage.setItem(BEST_KEY, JSON.stringify(all));
  } catch (err) {
    console.error('최고 기록을 저장하지 못했습니다:', err);
  }
}

async function fetchSeries(asset: RunnerAsset, end: string): Promise<OhlcPoint[]> {
  if (asset.kind === 'INDEX') return cleanOhlc(await getIndexCandles(FULL_START, end, asset.code, 'D'));
  return cleanOhlc(await getMacroIndicators(FULL_START, end, asset.code, 'D'));
}

const isTouchDevice = () => {
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
};

// 구간 미니 캔들 차트 (고가·저가 꼬리 포함)
const MiniCandles: React.FC<{ points: OhlcPoint[]; className?: string }> = ({ points, className = 'h-28' }) => {
  const W = 600;
  const H = 120;
  const lo = Math.min(...points.map((p) => p.low));
  const range = Math.max(...points.map((p) => p.high)) - lo || 1;
  const y = (v: number) => H - 3 - ((v - lo) / range) * (H - 6);
  const step = W / points.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={`w-full ${className}`} role="img" aria-label="구간 캔들 차트">
      {points.map((p, i) => {
        const x = i * step + step / 2;
        const up = p.close >= p.open;
        const tone = up ? 'stroke-red-600 dark:stroke-red-400 fill-red-600 dark:fill-red-400' : 'stroke-blue-600 dark:stroke-blue-400 fill-blue-600 dark:fill-blue-400';
        const top = y(Math.max(p.open, p.close));
        return (
          <g key={p.date} className={tone}>
            <line x1={x} x2={x} y1={y(p.high)} y2={y(p.low)} strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <rect x={x - step * 0.35} width={step * 0.7} y={top} height={Math.max(1, y(Math.min(p.open, p.close)) - top)} />
          </g>
        );
      })}
    </svg>
  );
};

const RunnerView: React.FC<Props> = ({ theme, onNavigate }) => {
  const [assetKey, setAssetKey] = useState(RUNNER_ASSETS[0].key);
  const [series, setSeries] = useState<{ key: string; points: OhlcPoint[] } | null>(null);
  const [seriesError, setSeriesError] = useState<string | null>(null);
  const [mode, setMode] = useState<'named' | 'custom'>('named');
  const [windowKey, setWindowKey] = useState('recent');
  const [customIso, setCustomIso] = useState('2020-01-02');

  const [run, setRun] = useState<{ id: number; map: RunnerMap; touch: boolean } | null>(null);
  const [hud, setHud] = useState<HudState | null>(null);
  const [ended, setEnded] = useState<{ rec: RunRecord; best: RunRecord; isBest: boolean } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<RunnerScene | null>(null);
  const themeRef = useRef(theme);
  const today = useMemo(() => dayjs().format('YYYYMMDD'), []);
  const asset = RUNNER_ASSETS.find((a) => a.key === assetKey) ?? RUNNER_ASSETS[0];

  // 고른 지표의 전체 일봉
  useEffect(() => {
    let cancelled = false;
    setSeriesError(null);
    fetchSeries(asset, today)
      .then((points) => {
        if (!cancelled) setSeries({ key: asset.key, points });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('차트 러너 가격 데이터를 불러오지 못했습니다:', err);
        setSeriesError('가격 데이터를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
      });
    return () => {
      cancelled = true;
    };
  }, [asset, today]);

  const points = series && series.key === asset.key ? series.points : null;
  const windows = useMemo(() => (points ? availableWindows(points) : []), [points]);

  // 지금 고른 맵 (미리보기·시작에 같이 씀)
  const map = useMemo<RunnerMap | null>(() => {
    if (!points) return null;
    if (mode === 'custom') {
      const w = customWindow(points, isoToYmd(customIso));
      if (!w) return null;
      return { asset, windowLabel: `${ymdToIso(w.points[0].date)}부터`, points: w.points, cmap: buildCandles(w.points, CLIMB_LIMIT), shifted: w.shifted };
    }
    const named = windows.find((w) => w.key === windowKey) ?? windows[0];
    if (!named) return null;
    const pts = namedWindow(points, named);
    if (!pts) return null;
    return { asset, windowLabel: named.label, points: pts, cmap: buildCandles(pts, CLIMB_LIMIT), shifted: false };
  }, [points, mode, customIso, windows, windowKey, asset]);

  // 테마는 장면을 다시 만들지 않고 색만 바꿈
  useEffect(() => {
    themeRef.current = theme;
    sceneRef.current?.setTheme(theme);
  }, [theme]);

  // 판마다 장면 만들기·정리
  useEffect(() => {
    const el = stageRef.current;
    if (!run || !el) return;
    let scene: RunnerScene;
    try {
      scene = new RunnerScene(el, run.map.cmap, themeRef.current, run.touch, {
        onHud: setHud,
        onFinish: (rec) => {
          const key = bestKeyOf(run.map);
          const prev = readBest(key);
          const isBest = isBetterRecord(rec, prev);
          if (isBest) saveBest(key, rec);
          setEnded({ rec, best: isBest || !prev ? rec : prev, isBest });
        },
      });
    } catch (err) {
      console.error('3D 화면을 만들지 못했습니다:', err);
      setSeriesError('이 기기에서는 3D 화면(WebGL)을 열 수 없습니다.');
      setRun(null);
      return;
    }
    sceneRef.current = scene;
    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [run]);

  // 키보드: WASD·방향키 이동, 스페이스 점프 (꾹 = 모아 뛰기)
  useEffect(() => {
    if (!run) return;
    const down = (e: KeyboardEvent) => {
      if (!MOVE_KEYS.has(e.code)) return;
      e.preventDefault();
      if (!e.repeat) sceneRef.current?.key(e.code, true);
    };
    const up = (e: KeyboardEvent) => {
      if (MOVE_KEYS.has(e.code)) sceneRef.current?.key(e.code, false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [run]);

  const start = (m: RunnerMap) => {
    setHud(null);
    setEnded(null);
    setRun((r) => ({ id: (r?.id ?? 0) + 1, map: m, touch: isTouchDevice() }));
  };

  const firstIso = points && points.length > 0 ? ymdToIso(points[0].date) : undefined;
  const lastIso = points && points.length > 0 ? ymdToIso(points[points.length - 1].date) : undefined;
  const loading = !seriesError && !points;
  const PILL = 'h-11 sm:h-9 px-4 rounded-pill border text-sm cursor-pointer';
  const pillTone = (on: boolean) => (on ? 'border-ink bg-ink text-canvas' : 'border-hairline text-ink hover:border-ink');
  const CHIP = 'px-2.5 py-1 rounded-pill bg-canvas/85 text-ink text-xs';

  // ── 게임 화면 ──
  if (run) {
    const m = run.map;
    const summary = windowSummary(m.points);
    const c = hud?.candle ?? null;
    const status = hud?.status ?? 'ready';
    const prevBest = readBest(bestKeyOf(m));
    return (
      <div className="w-full max-w-5xl mx-auto space-y-3">
        <div ref={stageRef} className="relative h-[68vh] min-h-[340px] max-h-[720px] rounded-panel overflow-hidden border border-hairline bg-surface select-none touch-none">
          {/* 위: 기록 + 지금 밟은 캔들 정보 (한 덩어리로 쌓아서 휴대폰에서도 겹치지 않게) */}
          <div className="absolute top-3 left-3 right-16 flex flex-col items-start gap-1.5 pointer-events-none z-20">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`${CHIP} font-semibold`}>{m.asset.label} · {m.windowLabel}</span>
              <span className={`${CHIP} num inline-flex items-center gap-1`}><Timer className="w-3.5 h-3.5" />{formatTime(hud?.timeMs ?? 0)}</span>
              <span className={`${CHIP} num`}>{hud?.furthest ?? 1} / {m.cmap.candles.length}일</span>
              <span className={`${CHIP} num`}>낙하 {hud?.falls ?? 0}</span>
            </div>
            {c && (
              <div className="px-3 py-2 rounded-md bg-canvas/85 text-[11px] text-ink num leading-relaxed">
                <div className="font-semibold">
                  {ymdToIso(c.date)} <span className={toneOf(c.changePct)}>{pct(c.changePct)}</span>
                </div>
                <div className="text-muted">시 {num(c.open)} · 고 {num(c.high)} · 저 {num(c.low)} · 종 {num(c.close)}</div>
              </div>
            )}
            {hud?.onFloor && status === 'playing' && (
              <div className="px-3 py-2 rounded-md bg-canvas/85 text-[11px] text-ink">바닥이에요. 낮은 캔들부터 다시 올라가세요.</div>
            )}
          </div>
          <button
            type="button"
            aria-label="그만하고 맵 고르기로"
            className="absolute top-2 right-2 z-30 w-11 h-11 inline-flex items-center justify-center rounded-full bg-canvas/85 text-ink cursor-pointer hover:bg-canvas"
            onClick={() => setRun(null)}
          >
            <X className="w-5 h-5" />
          </button>

          {/* PC: 점프 게이지 */}
          {!run.touch && (hud?.charge ?? 0) > 0 && (
            <div className="absolute left-1/2 bottom-6 -translate-x-1/2 w-48 h-2.5 rounded-pill bg-canvas/70 overflow-hidden pointer-events-none z-20">
              <div className="h-full bg-(--color-notion-blue)" style={{ width: `${Math.round((hud?.charge ?? 0) * 100)}%` }} />
            </div>
          )}

          {run.touch && status !== 'finished' && (
            <TouchControls
              charge={hud?.charge ?? 0}
              onStart={() => sceneRef.current?.start()}
              onStick={(x, y) => sceneRef.current?.setStick(x, y)}
              onLook={(dx, dy) => sceneRef.current?.look(dx, dy)}
              onJump={(d) => (d ? sceneRef.current?.jumpDown() : sceneRef.current?.jumpUp())}
            />
          )}

          {(status === 'ready' || status === 'paused') && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
              <div className="px-5 py-4 rounded-panel bg-canvas/90 text-center space-y-1.5 max-w-[20rem]">
                <p className="text-base font-semibold text-ink">
                  {status === 'paused' ? '일시정지' : '마지막 캔들의 깃발까지 올라가세요'}
                </p>
                <p className="text-sm text-ink">{run.touch ? '화면을 터치하면 시작' : status === 'paused' ? '화면을 클릭하면 계속' : '화면을 클릭하면 시작'}</p>
                {run.touch ? (
                  <p className="text-xs text-muted">왼쪽 조이스틱 이동 · 오른쪽 끌기 = 방향 · 점프 버튼 꾹 = 높이 점프</p>
                ) : (
                  <p className="text-xs text-muted">WASD 이동 · 마우스 = 방향 · 스페이스 꾹 = 높이 점프 · Esc 일시정지</p>
                )}
                <p className="text-[11px] text-subtle">몸통 위를 밟고, 윗꼬리 꼭대기에도 설 수 있어요. 떨어지면 바닥부터 다시.</p>
              </div>
            </div>
          )}
        </div>

        {ended && (
          <section className="bg-surface border border-hairline rounded-panel p-4 sm:p-5 space-y-4" aria-live="polite" aria-label="결과">
            <div className="space-y-1">
              <p className="text-sm text-muted">완주! {m.asset.label} {m.windowLabel}의 꼭대기에 도착했어요.</p>
              <p className="font-display text-3xl font-semibold tracking-tight num flex flex-wrap items-center gap-2">
                {formatTime(ended.rec.timeMs)}
                <span className="text-base font-medium text-muted">낙하 {ended.rec.falls}번</span>
                {ended.isBest && <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-pill bg-ink text-canvas"><Trophy className="w-3.5 h-3.5" />최고 기록</span>}
              </p>
              <p className="text-xs text-subtle num">이 맵 내 최고 {formatTime(ended.best.timeMs)} · 낙하 {ended.best.falls}번</p>
            </div>
            <div className="space-y-1">
              <p className="text-sm">
                {ymdToIso(summary.startDate)} ~ {ymdToIso(summary.endDate)} {m.asset.label}:{' '}
                <span className={`font-semibold num ${toneOf(summary.totalPct)}`}>{pct(summary.totalPct)}</span>
                <span className="text-muted"> (최대 낙폭 <span className="num">{pct(summary.maxDrawdownPct)}</span>, 최대 상승 <span className="num">{pct(summary.maxRisePct)}</span>)</span>
              </p>
              <MiniCandles points={m.points} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => start(m)} className="h-12 sm:h-10 px-5 inline-flex items-center gap-2 rounded-pill bg-(--color-notion-blue) hover:bg-(--color-notion-blue-active) text-white text-sm font-medium cursor-pointer">
                <RotateCcw className="w-4 h-4" />다시 하기
              </button>
              <button type="button" onClick={() => setRun(null)} className={`${PILL} h-12 sm:h-10 ${pillTone(false)} inline-flex items-center gap-2`}>
                <Footprints className="w-4 h-4" />다른 맵
              </button>
              <button type="button" onClick={() => onNavigate(m.asset.nav.category, m.asset.nav.item, m.asset.nav.symbol)} className={`${PILL} h-12 sm:h-10 ${pillTone(false)} inline-flex items-center gap-2`}>
                <ChartLine className="w-4 h-4" />{m.asset.label} 차트 보기
              </button>
            </div>
          </section>
        )}
        {!ended && prevBest && (
          <p className="text-xs text-muted inline-flex items-center gap-1"><Trophy className="w-3.5 h-3.5" />이 맵 내 최고 {formatTime(prevBest.timeMs)} · 낙하 {prevBest.falls}번</p>
        )}
      </div>
    );
  }

  // ── 맵 고르기 ──
  return (
    <div className="w-full max-w-5xl mx-auto space-y-4">
      <header className="space-y-1">
        <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2">
          <Footprints className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" aria-hidden="true" />
          차트 러너
        </h1>
        <p className="text-sm text-muted">실제 일봉이 3D 캔들이 됩니다. 개미를 움직여 마지막 캔들의 깃발까지 올라가 보세요.</p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] items-start">
        <section className="bg-surface border border-hairline rounded-panel p-4 space-y-4" aria-label="맵 고르기">
          <div className="space-y-2">
            <span className="text-xs font-medium text-muted">어떤 지표</span>
            <div className="flex flex-wrap gap-1.5">
              {RUNNER_ASSETS.map((a) => (
                <button key={a.key} type="button" onClick={() => setAssetKey(a.key)} className={`${PILL} ${pillTone(a.key === asset.key)}`}>{a.label}</button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-muted">어느 구간</span>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => setMode('named')} className={`${PILL} ${pillTone(mode === 'named')}`}>유명 구간</button>
              <button type="button" onClick={() => setMode('custom')} className={`${PILL} ${pillTone(mode === 'custom')}`}>직접 고르기</button>
            </div>
            {mode === 'named' ? (
              <ul className="space-y-1.5">
                {windows.map((w) => {
                  const on = (map?.windowLabel ?? '') === w.label;
                  return (
                    <li key={w.key}>
                      <button
                        type="button"
                        onClick={() => setWindowKey(w.key)}
                        className={`w-full min-h-12 px-3 py-2 rounded-md border text-left cursor-pointer ${on ? 'border-ink bg-surface-soft' : 'border-hairline hover:border-ink'}`}
                      >
                        <span className="block text-sm font-medium text-ink">{w.label}</span>
                        <span className="block text-[11px] text-muted">{w.desc}</span>
                      </button>
                    </li>
                  );
                })}
                {points && windows.length === 0 && <li className="text-sm text-muted">데이터가 없습니다.</li>}
              </ul>
            ) : (
              <label className="block space-y-1">
                <input
                  type="date"
                  className="w-full h-12 sm:h-10 px-3 rounded-input border border-hairline bg-canvas text-ink text-base sm:text-sm outline-none focus:border-ink"
                  value={customIso}
                  min={firstIso}
                  max={lastIso}
                  onChange={(e) => e.target.value && setCustomIso(e.target.value)}
                />
                <span className="block text-[11px] text-subtle">고른 날부터 {CUSTOM_LENGTH}거래일을 달립니다.{firstIso && ` 데이터: ${firstIso} ~ ${lastIso}`}</span>
              </label>
            )}
          </div>

          {/* 휴대폰: 목록 아래에서 바로 출발 (미리보기는 아래로 내리면 보임) */}
          {map && (
            <button
              type="button"
              onClick={() => start(map)}
              className="lg:hidden w-full h-12 inline-flex items-center justify-center gap-2 rounded-pill bg-(--color-notion-blue) hover:bg-(--color-notion-blue-active) text-white text-sm font-medium cursor-pointer"
            >
              <Play className="w-4 h-4" />{map.asset.label} · {map.windowLabel} 시작
            </button>
          )}
        </section>

        <section className="bg-surface border border-hairline rounded-panel p-4 sm:p-5 space-y-4 min-w-0" aria-label="맵 미리보기">
          {seriesError ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">{seriesError}</p>
          ) : loading ? (
            <LoadingSpinner message="차트 지형을 만드는 중입니다..." />
          ) : !map ? (
            <p className="text-sm text-muted">데이터가 없습니다. 다른 구간을 골라 주세요.</p>
          ) : (
            (() => {
              const s = windowSummary(map.points);
              const best = readBest(bestKeyOf(map));
              const climb = map.cmap.maxClimbIndex > 0 ? map.cmap.candles[map.cmap.maxClimbIndex] : null;
              return (
                <>
                  <div className="space-y-1">
                    <p className="text-sm text-muted">{map.asset.label} · {map.windowLabel}</p>
                    <p className="text-base font-semibold num">
                      {ymdToIso(s.startDate)} ~ {ymdToIso(s.endDate)} <span className={toneOf(s.totalPct)}>{pct(s.totalPct)}</span>
                    </p>
                    {map.shifted && <p className="text-[11px] text-subtle">고른 날 뒤로 {CUSTOM_LENGTH}거래일이 모자라서 시작을 {ymdToIso(map.points[0].date)}로 당겼어요.</p>}
                  </div>
                  <MiniCandles points={map.points} className="h-28 sm:h-36" />
                  <dl className="grid grid-cols-3 gap-2">
                    {[
                      { k: '캔들', v: `${map.cmap.candles.length}개` },
                      { k: '최대 낙폭', v: pct(s.maxDrawdownPct), tone: 'text-blue-600 dark:text-blue-400' },
                      { k: '가장 큰 오르막', v: climb ? `${pct(maxClimbPct(map.points, climb.index))}` : '-', tone: 'text-red-600 dark:text-red-400' },
                    ].map((t) => (
                      <div key={t.k} className="rounded-md border border-hairline px-3 py-2 min-w-0">
                        <dt className="text-[11px] text-muted truncate">{t.k}</dt>
                        <dd className={`text-sm font-semibold num ${t.tone ?? 'text-ink'}`}>{t.v}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-[11px] text-subtle">
                    {climb && `가장 큰 오르막은 ${ymdToIso(climb.date)}. `}
                    {map.cmap.scaled ? '급등일도 꾹 눌러 뛰면 오를 수 있게 높이를 조금 줄였어요.' : '차트 높이 그대로예요.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => start(map)}
                      className="h-12 px-6 inline-flex items-center gap-2 rounded-pill bg-(--color-notion-blue) hover:bg-(--color-notion-blue-active) text-white text-sm font-medium cursor-pointer"
                    >
                      <Play className="w-4 h-4" />시작
                    </button>
                    {best && <span className="text-xs text-muted inline-flex items-center gap-1 num"><Trophy className="w-3.5 h-3.5" />내 최고 {formatTime(best.timeMs)} · 낙하 {best.falls}번</span>}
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

export default RunnerView;
