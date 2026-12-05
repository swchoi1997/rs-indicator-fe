import { twMerge } from 'tailwind-merge';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LayoutList, Play, RotateCw, Save, Trash2 } from 'lucide-react';
import {
  adminCreateCustomIndicator,
  adminDeleteCustomIndicator,
  adminGetCustomIndicator,
  adminPreviewCustomIndicator,
  adminRecomputeCustomIndicator,
  adminUpdateCustomIndicator,
  getApiErrorMessage,
  getBatchRunRequest,
  isUnauthorizedError,
} from '../../api/client';
import type { CustomIndicatorDetail, CustomIndicatorMenuLink, CustomIndicatorPreview, ThemeMode } from '../../types';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { EmptyState } from '../common/EmptyState';
import { PreviewResult } from './PreviewResult';
import { SqlHelpPanel } from './SqlHelpPanel';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, INPUT, LABEL } from './adminStyles';
import { menuLinkState } from './menuLink';

interface CustomIndicatorEditorProps {
  code: string | null; // null = 새 지표
  theme: ThemeMode;
  onSaved: (code: string) => void;
  onDeleted: () => void;
  onChanged: () => void;
  onUnauthorized: () => void;
}

interface FormState {
  code: string;
  name: string;
  unit: string;
  description: string;
  sql_text: string;
}

const EMPTY_FORM: FormState = {
  code: '',
  name: '',
  unit: '',
  description: '',
  sql_text: '-- 결과 컬럼: date, open, high, low, close (날짜당 1행)\nSELECT date, open, high, low, close\nFROM macro_indicators\nWHERE symbol = \'US10Y\' AND period_type = \'D\'',
};

const CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,39}$/;
const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 120_000;

type Feedback = { tone: 'info' | 'success' | 'error'; text: string } | null;

const toForm = (d: CustomIndicatorDetail): FormState => ({
  code: d.code,
  name: d.name,
  unit: d.unit ?? '',
  description: d.description ?? '',
  sql_text: d.sql_text,
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// 연결된 메뉴 위치와 노출 상태 한 줄 요약
const menuLinkText = (link: CustomIndicatorMenuLink | null): string => {
  const state = menuLinkState(link);
  if (!link || state === 'none') return '메뉴에 없음 (대시보드에 안 보임)';
  const where = `${link.category_name ?? link.category_code} > ${link.item_name}`;
  return state === 'visible' ? `메뉴: ${where} · 보임` : `메뉴: ${where} · 숨김`;
};

export const CustomIndicatorEditor: React.FC<CustomIndicatorEditorProps> = ({
  code,
  theme,
  onSaved,
  onDeleted,
  onChanged,
  onUnauthorized,
}) => {
  const isNew = code === null;
  const [detail, setDetail] = useState<CustomIndicatorDetail | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [loading, setLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'preview' | 'save' | 'recompute' | 'delete'>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [preview, setPreview] = useState<CustomIndicatorPreview | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // 공통 오류 처리: 401이면 로그인 화면으로, 그 외는 메시지 표시
  const handleError = useCallback(
    (err: unknown, fallback: string) => {
      if (isUnauthorizedError(err)) {
        onUnauthorized();
        return;
      }
      console.error(fallback, err);
      if (mountedRef.current) setFeedback({ tone: 'error', text: getApiErrorMessage(err, fallback) });
    },
    [onUnauthorized]
  );

  useEffect(() => {
    if (code === null) return;
    let cancelled = false;
    adminGetCustomIndicator(code)
      .then((d) => {
        if (cancelled) return;
        setDetail(d);
        setForm(toForm(d));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isUnauthorizedError(err)) {
          onUnauthorized();
          return;
        }
        console.error('사용자 지표 조회 실패:', err);
        setLoadError(getApiErrorMessage(err, '지표를 불러오지 못했습니다.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [code, onUnauthorized]);

  const update = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const value = key === 'code' ? e.target.value.toUpperCase() : e.target.value;
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const sqlChangedSinceSave = detail !== null && form.sql_text !== detail.sql_text;
  const codeInvalid = isNew && form.code.length > 0 && !CODE_PATTERN.test(form.code);
  const canSave = form.name.trim().length > 0 && form.sql_text.trim().length > 0 && (!isNew || CODE_PATTERN.test(form.code));

  const runPreview = async () => {
    if (!form.sql_text.trim() || busy) return;
    setBusy('preview');
    setFeedback(null);
    try {
      const result = await adminPreviewCustomIndicator(form.sql_text);
      if (mountedRef.current) setPreview(result);
    } catch (err) {
      handleError(err, '미리보기를 실행하지 못했습니다.');
    } finally {
      if (mountedRef.current) setBusy(null);
    }
  };

  const save = async () => {
    if (!canSave || busy) return;
    setBusy('save');
    setFeedback(null);
    const input = {
      name: form.name,
      unit: form.unit,
      description: form.description,
      sql_text: form.sql_text,
    };
    try {
      const saved = isNew
        ? await adminCreateCustomIndicator({ ...input, code: form.code })
        : await adminUpdateCustomIndicator(form.code, input);
      if (!mountedRef.current) return;
      setDetail(saved);
      setForm(toForm(saved));
      setFeedback({
        tone: 'success',
        text: isNew
          ? "저장했습니다. '지금 계산'으로 결과를 만든 뒤 메뉴 편집에서 메뉴로 추가하세요."
          : "저장했습니다. SQL을 바꿨다면 '지금 계산'을 눌러야 대시보드에 반영됩니다.",
      });
      onSaved(saved.code);
    } catch (err) {
      handleError(err, '저장하지 못했습니다.');
    } finally {
      if (mountedRef.current) setBusy(null);
    }
  };

  // 계산 요청 후 배치 워커 처리 결과를 기다림
  const recompute = async () => {
    if (!detail || busy) return;
    setBusy('recompute');
    setFeedback({ tone: 'info', text: '계산 요청을 보냈습니다. 배치 워커가 처리하는 중입니다...' });
    try {
      const accepted = await adminRecomputeCustomIndicator(detail.code);
      const startedAt = Date.now();
      let warned = false;
      while (mountedRef.current) {
        await wait(POLL_INTERVAL_MS);
        if (!mountedRef.current) return;
        const req = await getBatchRunRequest(accepted.request_id);
        if (req.status === 'SUCCESS' || req.status === 'FAILED') {
          const refreshed = await adminGetCustomIndicator(detail.code);
          if (!mountedRef.current) return;
          setDetail(refreshed);
          onChanged();
          setFeedback(
            req.status === 'SUCCESS'
              ? { tone: 'success', text: `계산했습니다. ${(refreshed.last_row_count ?? 0).toLocaleString()}행을 저장했습니다.` }
              : { tone: 'error', text: `계산 실패: ${req.error_message ?? '알 수 없는 오류'}` }
          );
          return;
        }
        const elapsed = Date.now() - startedAt;
        if (elapsed > POLL_TIMEOUT_MS) {
          setFeedback({
            tone: 'error',
            text: '2분이 지나도 처리되지 않았습니다. 배치 워커(python -m app.worker)가 실행 중인지 확인하세요.',
          });
          return;
        }
        if (!warned && req.status === 'PENDING' && elapsed > 15_000) {
          warned = true;
          setFeedback({ tone: 'info', text: '아직 대기 중입니다. 배치 워커가 다른 작업을 처리 중이거나 꺼져 있을 수 있습니다...' });
        }
      }
    } catch (err) {
      handleError(err, '계산 요청을 처리하지 못했습니다.');
    } finally {
      if (mountedRef.current) setBusy(null);
    }
  };

  const remove = async () => {
    if (!detail || busy) return;
    if (!window.confirm(`'${detail.name}' 지표를 삭제할까요? 계산 결과와 연결된 메뉴 항목도 함께 지워집니다.`)) return;
    setBusy('delete');
    try {
      await adminDeleteCustomIndicator(detail.code);
      onDeleted();
    } catch (err) {
      handleError(err, '삭제하지 못했습니다.');
      if (mountedRef.current) setBusy(null);
    }
  };

  const insertSql = (sql: string) => {
    setForm((prev) => ({ ...prev, sql_text: sql }));
    setPreview(null);
  };

  if (loading) return <LoadingSpinner message="지표를 불러오는 중입니다..." />;
  if (loadError) return <EmptyState title={loadError} />;

  const feedbackClass =
    feedback?.tone === 'error'
      ? 'text-red-600 dark:text-red-400'
      : feedback?.tone === 'success'
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-muted';

  return (
    <div className="space-y-4">
      <section className="bg-surface border border-hairline rounded-panel shadow-flat p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold tracking-tight truncate">
              {isNew ? '새 사용자 지표' : detail?.name}
            </h2>
            {detail && (
              <p className="text-[11px] text-muted mt-0.5">
                {menuLinkText(detail.menu_item)}
                {' · '}
                {detail.last_run_at ? (
                  <>
                    마지막 계산 <span className="num">{detail.last_run_at}</span>
                    {detail.last_status === 'FAILED' ? ' (실패)' : ''}
                  </>
                ) : (
                  '아직 계산 전'
                )}
              </p>
            )}
          </div>
          {detail?.last_status === 'FAILED' && detail.last_error && (
            <p className="w-full text-xs text-red-600 dark:text-red-400 whitespace-pre-wrap break-words">
              마지막 계산 오류: {detail.last_error}
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className={LABEL}>지표 코드 {isNew && <span className="text-subtle">(저장 후 변경 불가)</span>}</span>
            <input
              value={form.code}
              onChange={update('code')}
              disabled={!isNew}
              placeholder="KRW_NASDAQ"
              maxLength={40}
              autoCapitalize="characters"
              spellCheck={false}
              className={twMerge(INPUT, 'font-mono')}
            />
            {codeInvalid && (
              <span className="block text-[11px] text-red-600 dark:text-red-400">
                영문 대문자로 시작하고 대문자·숫자·_ 만 2~40자로 써주세요.
              </span>
            )}
          </label>
          <label className="block space-y-1.5">
            <span className={LABEL}>이름 (사이드바 표시)</span>
            <input value={form.name} onChange={update('name')} maxLength={100} placeholder="원화 환산 나스닥" className={INPUT} />
          </label>
          <label className="block space-y-1.5">
            <span className={LABEL}>단위</span>
            <input value={form.unit} onChange={update('unit')} maxLength={20} placeholder="KRW, %, pt" className={INPUT} />
          </label>
          <label className="block space-y-1.5">
            <span className={LABEL}>설명</span>
            <input value={form.description} onChange={update('description')} maxLength={500} placeholder="나스닥 지수 × 원/달러 환율" className={INPUT} />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="flex items-center justify-between gap-2">
            <span className={LABEL}>SQL</span>
            <span className="text-[11px] text-subtle hidden sm:inline">Ctrl/⌘ + Enter 미리보기</span>
          </span>
          <textarea
            value={form.sql_text}
            onChange={update('sql_text')}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void runPreview();
              }
            }}
            rows={12}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="w-full min-h-56 px-3 py-2.5 rounded-input border border-hairline bg-canvas text-ink font-mono text-[13px] leading-relaxed outline-none focus:border-ink resize-y"
          />
          {sqlChangedSinceSave && (
            <span className="block text-[11px] text-muted">SQL이 저장된 내용과 다릅니다. 저장 후 '지금 계산'을 눌러야 반영됩니다.</span>
          )}
        </label>

        <SqlHelpPanel onInsertSql={insertSql} onUnauthorized={onUnauthorized} />

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button type="button" onClick={runPreview} disabled={!form.sql_text.trim() || busy !== null} className={BTN_SECONDARY}>
            <Play className="w-4 h-4" />
            {busy === 'preview' ? '실행 중...' : '미리보기'}
          </button>
          <button type="button" onClick={save} disabled={!canSave || busy !== null} className={BTN_PRIMARY}>
            <Save className="w-4 h-4" />
            {busy === 'save' ? '저장 중...' : '저장'}
          </button>
          {detail && (
            <>
              <button type="button" onClick={recompute} disabled={busy !== null || sqlChangedSinceSave} className={BTN_SECONDARY} title={sqlChangedSinceSave ? '먼저 저장하세요' : undefined}>
                <RotateCw className={`w-4 h-4 ${busy === 'recompute' ? 'animate-spin' : ''}`} />
                {busy === 'recompute' ? '계산 중...' : '지금 계산'}
              </button>
              {/* 대시보드 노출은 메뉴 편집에서만 관리 */}
              <a href="#menu" className={BTN_SECONDARY}>
                <LayoutList className="w-4 h-4" />
                {detail.menu_item ? '메뉴에서 관리' : '메뉴에 추가하기'}
              </a>
              <button type="button" onClick={remove} disabled={busy !== null} className={twMerge(BTN_DANGER, 'sm:ml-auto')}>
                <Trash2 className="w-4 h-4" />
                삭제
              </button>
            </>
          )}
        </div>

        {feedback && (
          <p role={feedback.tone === 'error' ? 'alert' : 'status'} className={`text-xs whitespace-pre-wrap break-words ${feedbackClass}`}>
            {feedback.text}
          </p>
        )}
      </section>

      {preview && <PreviewResult preview={preview} symbol={form.code || 'PREVIEW'} theme={theme} />}
    </div>
  );
};
