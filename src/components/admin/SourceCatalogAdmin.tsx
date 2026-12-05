import { twMerge } from 'tailwind-merge';
import React, { useMemo, useState } from 'react';
import { ChevronRight, Eye, Plus, Trash2 } from 'lucide-react';
import {
  adminCreateSourceCatalogItem,
  adminDeleteSourceCatalogItem,
  adminListSourceCatalog,
  adminListTargetSources,
  adminUpdateSourceCatalogItem,
} from '../../api/client';
import type { CatalogCadence, SourceCatalogItem, SourceCatalogUpdate, SourceForm } from '../../types';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { FeedbackLine, SectionCard, Toggle, useAdminAction, useAdminList } from './adminUi';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, INPUT, LABEL } from './adminStyles';
import { PreviewResultBox } from './PreviewResultBox';
import { isClosedCodeList, SYMBOL_PATTERN } from './sourceCatalog.ts';
import { previewKeyOf, usePreviewRequest } from './usePreviewRequest';

interface SourceCatalogAdminProps {
  onUnauthorized: () => void;
  // 등록·수정·삭제 후 ('수집 대상 추가' 드롭다운 다시 불러오기)
  onChanged: () => void;
}

const SELECT = twMerge(INPUT, 'pr-8 cursor-pointer');
const CADENCES: CatalogCadence[] = ['D', 'W', 'M', 'Q', 'Y'];
const EMPTY = { code: '', name: '', category: '', unit: '', symbol: '' };

const CatalogRow: React.FC<{
  item: SourceCatalogItem;
  categoryListId: string;
  busy: boolean;
  onSave: (item: SourceCatalogItem, input: SourceCatalogUpdate) => void;
  onDelete: (item: SourceCatalogItem) => void;
}> = ({ item, categoryListId, busy, onSave, onDelete }) => {
  const [name, setName] = useState(item.name);
  const [category, setCategory] = useState(item.category);
  const [unit, setUnit] = useState(item.unit);
  const dirty = name.trim() !== item.name || category.trim() !== item.category || unit.trim() !== item.unit;
  const valid = name.trim().length > 0 && category.trim().length > 0;

  return (
    <li className={`p-3 flex flex-col lg:flex-row lg:items-center gap-2 ${item.is_active ? '' : 'opacity-70'}`}>
      <div className="flex items-center gap-1.5 lg:w-44 shrink-0 min-w-0">
        <span className="font-mono text-sm text-ink truncate" title={item.name_en ?? undefined}>
          {item.code}
        </span>
        {item.origin === 'ADMIN' && <span className="h-5 px-1.5 inline-flex items-center rounded-pill border border-hairline text-[10px] text-muted shrink-0">직접 등록</span>}
        {item.collected && <span className="text-[10px] text-emerald-700 dark:text-emerald-400 shrink-0">추가됨</span>}
        {!item.is_active && <span className="text-[10px] text-subtle shrink-0">숨김</span>}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_7rem_5rem] gap-2 flex-1 min-w-0">
        <input aria-label={`${item.code} 이름`} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} className={twMerge(INPUT, 'col-span-2 sm:col-span-1')} />
        <input aria-label={`${item.code} 분류`} value={category} maxLength={30} list={categoryListId} onChange={(e) => setCategory(e.target.value)} className={INPUT} />
        <input aria-label={`${item.code} 단위`} value={unit} maxLength={20} onChange={(e) => setUnit(e.target.value)} className={INPUT} />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
        {dirty && (
          <button
            type="button"
            disabled={busy || !valid}
            onClick={() => onSave(item, { name: name.trim(), category: category.trim(), unit: unit.trim(), is_active: item.is_active })}
            className={BTN_PRIMARY}
          >
            저장
          </button>
        )}
        <Toggle
          checked={item.is_active}
          label={`${item.name} 드롭다운에 표시`}
          disabled={busy}
          onChange={(v) => onSave(item, { name: item.name, category: item.category, unit: item.unit, is_active: v })}
        />
        {item.origin === 'ADMIN' && (
          <button type="button" disabled={busy} onClick={() => onDelete(item)} aria-label={`${item.name} 목록에서 삭제`} className={twMerge(BTN_DANGER, 'px-3')}>
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </li>
  );
};

// 수집 가능 목록: 기본 목록(FRED 주요 지표·Yahoo·토스) + 관리자 직접 등록. '수집 대상 추가' 드롭다운에 쓰임
export const SourceCatalogAdmin: React.FC<SourceCatalogAdminProps> = ({ onUnauthorized, onChanged }) => {
  const sources = useAdminList(adminListTargetSources, onUnauthorized, '출처 목록을 불러오지 못했습니다.');
  const items = useAdminList(adminListSourceCatalog, onUnauthorized, '수집 가능 목록을 불러오지 못했습니다.');
  const { feedback, setFeedback, busyKey, run } = useAdminAction(onUnauthorized);
  const { preview, runPreview, reset: resetPreview } = usePreviewRequest(onUnauthorized);
  const [provider, setProvider] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [query, setQuery] = useState('');
  const [rowsVersion, setRowsVersion] = useState(0);

  const list = sources.data ?? [];
  const source: SourceForm | null = list.find((s) => s.provider === provider) ?? list[0] ?? null;
  const all = items.data ?? [];
  const providerItems = useMemo(() => all.filter((it) => it.provider === source?.provider), [all, source?.provider]);
  const categories = useMemo(() => Array.from(new Set(providerItems.map((it) => it.category))), [providerItems]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return providerItems;
    return providerItems.filter((it) => [it.name, it.code, it.name_en ?? '', it.category].some((v) => v.toLowerCase().includes(q)));
  }, [providerItems, query]);

  const code = form.code.trim();
  const codeValid = !!source && code.length > 0 && new RegExp(source.code_pattern).test(code);
  const exists = providerItems.some((it) => it.code === code);
  const previewKey = source ? previewKeyOf(source.provider, code) : '';
  const previewOk = preview.state === 'done' && preview.key === previewKey && preview.result.count > 0;
  const symbol = form.symbol.trim().toUpperCase();
  const busy = busyKey !== null || preview.state === 'waiting';
  const canSave = previewOk && !exists && SYMBOL_PATTERN.test(symbol) && form.name.trim().length > 0 && form.category.trim().length > 0 && !busy;
  const categoryListId = `catalog-categories-${source?.provider ?? 'none'}`;

  const changeSource = (next: string) => {
    setProvider(next);
    setForm(EMPTY);
    setQuery('');
    resetPreview();
    setFeedback(null);
  };

  const changed = () => {
    items.reload();
    setRowsVersion((v) => v + 1);
    onChanged();
  };

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!source || !canSave || preview.state !== 'done') return;
    const cadence = CADENCES.find((c) => c === preview.result.cadence) ?? 'D';
    const res = await run(
      'create',
      () =>
        adminCreateSourceCatalogItem({
          provider: source.provider,
          code,
          name: form.name.trim(),
          category: form.category.trim(),
          unit: form.unit.trim(),
          cadence,
          symbol_suggest: symbol,
        }),
      (r) => `${r.name}(${r.code})을 목록에 등록했습니다. 위 '수집 대상 추가'에서 고를 수 있습니다.`,
      '목록에 등록하지 못했습니다.'
    );
    if (!res.ok) return;
    setForm(EMPTY);
    resetPreview();
    changed();
  };

  const save = async (item: SourceCatalogItem, input: SourceCatalogUpdate) => {
    const res = await run(
      `save:${item.code}`,
      () => adminUpdateSourceCatalogItem(item.provider, item.code, input),
      (r) => (r.is_active !== item.is_active ? `${r.name}을(를) 드롭다운에서 ${r.is_active ? '다시 보이게' : '숨기게'} 했습니다.` : `${r.name}을(를) 저장했습니다.`),
      '저장하지 못했습니다.'
    );
    if (res.ok) changed();
  };

  const remove = async (item: SourceCatalogItem) => {
    if (!window.confirm(`${item.name}(${item.code})을 목록에서 삭제할까요? 이미 추가한 수집 대상과 모은 데이터는 그대로 남습니다.`)) return;
    const res = await run(`del:${item.code}`, () => adminDeleteSourceCatalogItem(item.provider, item.code), `${item.name}을(를) 목록에서 삭제했습니다.`, '삭제하지 못했습니다.');
    if (res.ok) changed();
  };

  return (
    <SectionCard
      title="수집 가능 목록"
      description="'수집 대상 추가' 드롭다운에 나오는 지표 목록입니다. 목록에 없는 코드는 미리보기로 확인한 뒤 직접 등록하세요. 기본 목록은 삭제 대신 숨길 수 있습니다."
      actions={
        list.length > 0 && source ? (
          <select aria-label="출처" value={source.provider} disabled={busy} onChange={(e) => changeSource(e.target.value)} className={twMerge(SELECT, 'w-44')}>
            {list.map((s) => (
              <option key={s.provider} value={s.provider}>
                {s.name}
              </option>
            ))}
          </select>
        ) : null
      }
    >
      {(sources.loading && !sources.data) || (items.loading && !items.data) ? (
        <LoadingSpinner message="수집 가능 목록을 불러오는 중입니다..." />
      ) : !source ? (
        <p className="p-4 text-xs text-red-600 dark:text-red-400">{sources.error ?? '등록할 수 있는 출처가 없습니다.'}</p>
      ) : (
        <div className="p-3 sm:p-4 space-y-3">
          <datalist id={categoryListId}>
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          {isClosedCodeList(source.code_pattern) ? (
            <p className="text-xs text-muted">
              {source.name}는 정해진 코드만 수집할 수 있어 직접 등록할 것이 없습니다. 아래 목록에서 이름·분류를 고치거나 숨길 수 있습니다.
            </p>
          ) : (
            <form onSubmit={register} className="space-y-2">
              <p className={LABEL}>직접 등록 · {source.name}</p>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] items-end">
                <label className="block space-y-1">
                  <span className={LABEL}>{source.code_label}</span>
                  <input
                    value={form.code}
                    onChange={(e) => {
                      setForm({ ...form, code: e.target.value });
                      resetPreview();
                    }}
                    placeholder={source.code_example}
                    maxLength={50}
                    spellCheck={false}
                    autoCapitalize="none"
                    className={twMerge(INPUT, 'font-mono')}
                  />
                </label>
                <button type="button" onClick={() => void runPreview(source.provider, code)} disabled={busy || !codeValid || exists} className={BTN_SECONDARY}>
                  <Eye className="w-4 h-4" />
                  {preview.state === 'waiting' ? '조회 중...' : '미리보기'}
                </button>
              </div>
              {code.length > 0 && !codeValid && <p className="text-[11px] text-red-600 dark:text-red-400">형식이 올바르지 않습니다 (예: {source.code_example}).</p>}
              {exists && <p className="text-[11px] text-muted">이미 목록에 있는 코드입니다. 아래 목록에서 수정하세요.</p>}
              {code && <PreviewResultBox preview={preview} previewKey={previewKey} />}
              {previewOk && (
                <div className="grid gap-2 items-end sm:grid-cols-[minmax(0,1fr)_8rem_6rem_9rem_auto]">
                  <label className="block space-y-1">
                    <span className={LABEL}>이름</span>
                    <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={source.name_example} maxLength={100} className={INPUT} />
                  </label>
                  <label className="block space-y-1">
                    <span className={LABEL}>분류</span>
                    <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} list={categoryListId} placeholder={categories[0] ?? '분류'} maxLength={30} className={INPUT} />
                  </label>
                  <label className="block space-y-1">
                    <span className={LABEL}>단위</span>
                    <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder={source.unit_example} maxLength={20} className={INPUT} />
                  </label>
                  <label className="block space-y-1">
                    <span className={LABEL}>심볼 기본값</span>
                    <input
                      value={form.symbol}
                      onChange={(e) => setForm({ ...form, symbol: e.target.value.toUpperCase() })}
                      placeholder={source.symbol_example}
                      maxLength={20}
                      autoCapitalize="characters"
                      spellCheck={false}
                      className={twMerge(INPUT, 'font-mono')}
                    />
                  </label>
                  <button type="submit" disabled={!canSave} className={BTN_PRIMARY}>
                    <Plus className="w-4 h-4" />
                    등록
                  </button>
                  {form.symbol.length > 0 && !SYMBOL_PATTERN.test(symbol) && (
                    <p className="sm:col-span-5 text-[11px] text-red-600 dark:text-red-400">심볼은 영문 대문자로 시작하는 대문자·숫자·_ 2~20자입니다.</p>
                  )}
                </div>
              )}
            </form>
          )}
          <FeedbackLine feedback={feedback} />

          <details className="group rounded-md border border-hairline">
            <summary className="px-3 h-11 flex items-center gap-1.5 cursor-pointer select-none text-sm text-ink [&::-webkit-details-marker]:hidden">
              <ChevronRight className="w-4 h-4 text-muted transition-transform group-open:rotate-90" aria-hidden />
              목록 관리 · {source.name} <span className="num text-muted">({providerItems.length})</span>
              <span className="ml-auto hidden sm:inline text-[11px] text-muted">이름·분류 수정, 숨기기</span>
            </summary>
            <div className="border-t border-hairline">
              <div className="p-3">
                <input type="search" aria-label="목록 검색" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="이름·코드·분류 검색" className={INPUT} />
              </div>
              {items.error && (
                <p role="alert" className="px-3 pb-3 text-xs text-red-600 dark:text-red-400">
                  {items.error}
                </p>
              )}
              {filtered.length === 0 ? (
                <p className="px-3 pb-3 text-xs text-muted">데이터가 없습니다.</p>
              ) : (
                <ul className="divide-y divide-hairline border-t border-hairline">
                  {filtered.map((it) => (
                    <CatalogRow key={`${it.provider}:${it.code}:${rowsVersion}`} item={it} categoryListId={categoryListId} busy={busy} onSave={save} onDelete={remove} />
                  ))}
                </ul>
              )}
            </div>
          </details>
        </div>
      )}
    </SectionCard>
  );
};
