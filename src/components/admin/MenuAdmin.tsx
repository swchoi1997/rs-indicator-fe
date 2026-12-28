import { twMerge } from 'tailwind-merge';
import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Check, ExternalLink, Plus, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import {
  adminCreateMenuItem,
  adminDeleteMenuItem,
  adminGetDataCatalog,
  adminGetMenu,
  adminListCustomIndicators,
  adminReorderMenuCategories,
  adminReorderMenuItems,
  adminUpdateMenuCategory,
  adminUpdateMenuItem,
} from '../../api/client';
import type { AdminMenuCategory, AdminMenuItem, CatalogDataset, CatalogWarning, CustomIndicator } from '../../types';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { EmptyState } from '../common/EmptyState';
import { FeedbackLine, SectionCard, Toggle, useAdminAction, useAdminList } from './adminUi';
import { BTN_PRIMARY, INPUT } from './adminStyles';
import { PROVIDER_SHORT, WarningBadges, datasetProviders, focusHref, formatYmd, useFocusRow } from './catalogUi';

interface MenuAdminProps {
  onUnauthorized: () => void;
  // #menu/<item_code> 로 들어오면 그 항목으로 이동
  focusKey?: string | null;
}

// 사이드바가 DB 메뉴 대신 별도로 그리는 카테고리 (편집해도 사이드바에는 일부만 반영)
const CATEGORY_NOTES: Record<string, string> = {
  STOCK: "사이드바의 '관심 종목'은 데이터 수집 > 관심 종목 목록으로 그려집니다. 여기서는 순서만 반영됩니다.",
  CUSTOM: "사용자 지표는 이 카테고리나 다른 카테고리 아래의 '추가'로 넣습니다. 항목이 없으면 사이드바에 나오지 않습니다.",
};

// 사이드바가 메뉴 항목 대신 관심 종목 목록으로 그리는 카테고리 (사용자 지표를 넣을 수 없음, 백엔드와 같은 규칙)
const CUSTOM_EXCLUDED_CATEGORIES = new Set(['STOCK']);
const canHoldCustom = (categoryCode: string) => !CUSTOM_EXCLUDED_CATEGORIES.has(categoryCode);

const SELECT = twMerge(INPUT, 'pr-8 cursor-pointer');

const move = <T,>(list: T[], index: number, delta: number): T[] => {
  const next = [...list];
  const target = index + delta;
  if (target < 0 || target >= next.length) return list;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};

// 이름 입력 + 변경 시에만 저장 버튼
const NameEditor: React.FC<{
  value: string;
  label: string;
  disabled: boolean;
  onSave: (name: string) => void;
}> = ({ value, label, disabled, onSave }) => {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  // 서버 값이 바뀌면 입력값도 맞춤 (렌더 중 동기화)
  if (synced !== value) {
    setSynced(value);
    setDraft(value);
  }
  const dirty = draft.trim() !== value && draft.trim().length > 0;
  return (
    <form
      className="flex items-center gap-1 min-w-0 flex-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty) onSave(draft.trim());
      }}
    >
      <input
        aria-label={label}
        value={draft}
        maxLength={100}
        onChange={(e) => setDraft(e.target.value)}
        className={twMerge(INPUT, 'min-w-0')}
      />
      {dirty && (
        <button
          type="submit"
          disabled={disabled}
          aria-label={`${label} 저장`}
          className="w-10 h-10 shrink-0 inline-flex items-center justify-center rounded-pill bg-primary text-on-primary dark:bg-ink dark:text-canvas disabled:opacity-40 cursor-pointer"
        >
          <Check className="w-4 h-4" />
        </button>
      )}
    </form>
  );
};

const OrderButtons: React.FC<{
  label: string;
  isFirst: boolean;
  isLast: boolean;
  disabled: boolean;
  onMove: (delta: number) => void;
}> = ({ label, isFirst, isLast, disabled, onMove }) => (
  <div className="flex items-center shrink-0">
    <button
      type="button"
      aria-label={`${label} 위로`}
      disabled={disabled || isFirst}
      onClick={() => onMove(-1)}
      className="w-9 h-10 inline-flex items-center justify-center rounded-md text-muted hover:text-ink hover:bg-surface-soft disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
    >
      <ArrowUp className="w-4 h-4" />
    </button>
    <button
      type="button"
      aria-label={`${label} 아래로`}
      disabled={disabled || isLast}
      onClick={() => onMove(1)}
      className="w-9 h-10 inline-flex items-center justify-center rounded-md text-muted hover:text-ink hover:bg-surface-soft disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
    >
      <ArrowDown className="w-4 h-4" />
    </button>
  </div>
);

// 메뉴 항목이 보여 주는 수집 데이터 한 줄 (출처·최신 날짜·경고, 누르면 수집 대상의 해당 줄로)
const MenuDataLine: React.FC<{ datasets: CatalogDataset[] }> = ({ datasets }) => {
  if (datasets.length === 0) return null;
  const warnings = Array.from(new Set(datasets.flatMap((d) => d.warnings))) as CatalogWarning[];
  const latest = datasets.reduce<string | null>((acc, d) => (d.latest_date && (!acc || d.latest_date > acc) ? d.latest_date : acc), null);
  const single = datasets.length === 1 ? datasets[0] : null;
  const source = single?.sources[0];
  const href = single ? focusHref('collect', single.key) : focusHref('collect', `group:${datasets[0].group}`);
  return (
    <div className="flex flex-wrap items-center gap-1.5 mt-1 sm:pl-[4.5rem] text-[11px] text-muted">
      <a href={href} className="underline decoration-hairline underline-offset-2 hover:text-ink">
        {single ? (
          <>
            {source ? PROVIDER_SHORT[source.provider] ?? source.provider : '수집 배치 없음'}
            {source?.external_code && <span className="font-mono"> · {source.external_code}</span>}
          </>
        ) : (
          <>
            데이터 <span className="num">{datasets.length}</span>개 · {Array.from(new Set(datasets.map(datasetProviders))).join(', ')}
          </>
        )}
        {' · 최신 '}
        <span className="num">{formatYmd(latest)}</span>
      </a>
      <WarningBadges warnings={warnings} hideInfo />
    </div>
  );
};

// 메뉴에 넣을 수 있는 데이터 (아직 메뉴에 없는 것만)
type AddOption = { kind: 'custom' | 'macro' | 'index'; code: string; name: string; ready: boolean };
const KIND_LABEL: Record<AddOption['kind'], string> = { custom: '사용자 지표', macro: '거시 지표', index: '시장 지수' };

// 카테고리에 데이터 추가: 사용자 지표(관심 종목 외 모든 카테고리), 거시 지표(거시 경제 카테고리만)
const AddDataItemForm: React.FC<{
  categoryName: string;
  options: AddOption[];
  disabled: boolean;
  onAdd: (option: AddOption, itemName: string) => void;
}> = ({ categoryName, options, disabled, onAdd }) => {
  const [value, setValue] = useState('');
  const [name, setName] = useState('');
  const selected = options.find((o) => `${o.kind}:${o.code}` === value) ?? null;
  const kinds = (['custom', 'macro', 'index'] as const).filter((k) => options.some((o) => o.kind === k));
  return (
    <form
      className="flex flex-col sm:flex-row gap-2 p-2 pl-3 sm:pl-6 border-t border-hairline"
      onSubmit={(e) => {
        e.preventDefault();
        if (selected && name.trim()) onAdd(selected, name.trim());
      }}
    >
      <select
        aria-label={`${categoryName}에 추가할 데이터`}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const next = options.find((o) => `${o.kind}:${o.code}` === e.target.value);
          setValue(e.target.value);
          setName(next?.name ?? '');
        }}
        className={twMerge(SELECT, 'sm:w-64')}
      >
        <option value="">{kinds.map((k) => KIND_LABEL[k]).join('·')} 추가…</option>
        {kinds.map((k) => (
          <optgroup key={k} label={KIND_LABEL[k]}>
            {options
              .filter((o) => o.kind === k)
              .map((o) => (
                <option key={`${o.kind}:${o.code}`} value={`${o.kind}:${o.code}`}>
                  {o.name} ({o.code})
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      {selected && (
        <>
          <input
            aria-label="메뉴 이름"
            value={name}
            maxLength={100}
            onChange={(e) => setName(e.target.value)}
            placeholder="메뉴에 보일 이름"
            className={twMerge(INPUT, 'min-w-0 sm:flex-1')}
          />
          <button type="submit" disabled={disabled || !name.trim()} className={BTN_PRIMARY}>
            <Plus className="w-4 h-4" />
            추가
          </button>
        </>
      )}
    </form>
  );
};

export const MenuAdmin: React.FC<MenuAdminProps> = ({ onUnauthorized, focusKey = null }) => {
  const { data, setData, error, loading, reload } = useAdminList<AdminMenuCategory[]>(
    adminGetMenu,
    onUnauthorized,
    '메뉴를 불러오지 못했습니다.'
  );
  const indicatorList = useAdminList<CustomIndicator[]>(
    adminListCustomIndicators,
    onUnauthorized,
    '사용자 지표 목록을 불러오지 못했습니다.'
  );
  const catalog = useAdminList(adminGetDataCatalog, onUnauthorized, '데이터 출처를 불러오지 못했습니다.');
  const { feedback, busyKey, run } = useAdminAction(onUnauthorized);
  const busy = busyKey !== null;
  useFocusRow(focusKey, !loading);

  const categories = data ?? [];
  // 메뉴 항목 → 그 항목이 보여 주는 수집 데이터 (데이터 카탈로그의 menu_items 역방향)
  const datasetsByItem = new Map<string, CatalogDataset[]>();
  for (const d of catalog.data?.datasets ?? []) {
    for (const m of d.menu_items) {
      const list = datasetsByItem.get(m.item_code) ?? [];
      list.push(d);
      datasetsByItem.set(m.item_code, list);
    }
  }
  const reloadCatalog = catalog.reload;
  const customOptions: AddOption[] = (indicatorList.data ?? [])
    .filter((i) => !i.menu_item)
    .map((i) => ({ kind: 'custom', code: i.code, name: i.name, ready: i.last_status === 'SUCCESS' }));
  // 메뉴에 없는 거시 지표 (기준금리는 '주요국 기준금리 비교' 한 메뉴로 보여 줌)
  const macroOptions: AddOption[] = (catalog.data?.datasets ?? [])
    .filter((d) => d.target?.kind === 'macro' && d.group !== 'rates' && d.menu_items.length === 0)
    .map((d) => ({ kind: 'macro', code: d.target?.key ?? d.key, name: d.label, ready: !!d.latest_date }));
  // 메뉴에 없는 국내 시장 지수 (관리자가 추가한 지수 등)
  const indexOptions: AddOption[] = (catalog.data?.datasets ?? [])
    .filter((d) => d.target?.kind === 'index' && d.menu_items.length === 0)
    .map((d) => ({ kind: 'index', code: d.target?.key ?? d.key, name: d.label, ready: !!d.latest_date }));
  const optionsFor = (categoryCode: string): AddOption[] => [
    ...(canHoldCustom(categoryCode) ? customOptions : []),
    ...(categoryCode === 'MACRO' ? macroOptions : []),
    ...(categoryCode === 'MARKET' ? indexOptions : []),
  ];
  const customTargets = categories.filter((c) => canHoldCustom(c.category_code));
  // 관리자가 추가한 Yahoo 지표는 거시 경제 ↔ 시장 지수만 (TODO 031)
  const macroTargets = categories.filter((c) => c.category_code === 'MACRO' || c.category_code === 'MARKET');
  const reloadAll = () => {
    reload();
    indicatorList.reload();
    reloadCatalog();
  };

  const addDataItem = async (cat: AdminMenuCategory, option: AddOption, itemName: string) => {
    const emptyWarning =
      option.kind === 'custom'
        ? '이 지표는 아직 계산에 성공한 결과가 없어 대시보드에 빈 화면이 보입니다. 그래도 추가할까요?'
        : '이 지표는 아직 모은 데이터가 없어 대시보드에 빈 화면이 보입니다. 데이터 수집 화면에서 과거 데이터를 먼저 수집하세요. 그래도 추가할까요?';
    if (!option.ready && !window.confirm(emptyWarning)) return;
    const source =
      option.kind === 'custom'
        ? { custom_indicator_code: option.code }
        : option.kind === 'macro'
          ? { macro_symbol: option.code }
          : { index_code: option.code };
    const res = await run(
      `add:${cat.category_code}`,
      () => adminCreateMenuItem({ category_code: cat.category_code, ...source, item_name: itemName }),
      `'${cat.category_name}'에 추가했습니다. 대시보드 사이드바에 바로 보입니다.`,
      '메뉴에 추가하지 못했습니다.'
    );
    if (res.ok) reloadAll();
  };

  const moveCustomItem = async (item: AdminMenuItem, categoryCode: string) => {
    const target = categories.find((c) => c.category_code === categoryCode);
    if (!target || categoryCode === item.category_code) return;
    const res = await run(
      `item:${item.item_code}`,
      () => adminUpdateMenuItem(item.item_code, { item_name: item.item_name, is_active: item.is_active, category_code: categoryCode }),
      `'${target.category_name}' 카테고리 맨 아래로 옮겼습니다.`,
      '항목을 옮기지 못했습니다.'
    );
    if (res.ok) reloadAll();
  };

  const deleteCustomItem = async (item: AdminMenuItem) => {
    if (!window.confirm(`'${item.item_name}' 메뉴 항목을 삭제할까요? 데이터는 남고 대시보드에서만 빠집니다.`)) return;
    const res = await run(`item:${item.item_code}`, () => adminDeleteMenuItem(item.item_code), '메뉴에서 삭제했습니다.', '메뉴 항목을 삭제하지 못했습니다.');
    if (res.ok) reloadAll();
  };

  const updateCategory = async (cat: AdminMenuCategory, patch: Partial<Pick<AdminMenuCategory, 'category_name' | 'is_active'>>) => {
    const next = { category_name: patch.category_name ?? cat.category_name, is_active: patch.is_active ?? cat.is_active };
    const res = await run(`cat:${cat.category_code}`, () => adminUpdateMenuCategory(cat.category_code, next), '저장했습니다.', '카테고리를 저장하지 못했습니다.');
    if (res.ok) {
      setData((prev) => (prev ?? []).map((c) => (c.category_code === cat.category_code ? { ...c, ...next } : c)));
      reloadCatalog();
    }
  };

  const updateItem = async (
    cat: AdminMenuCategory,
    itemCode: string,
    patch: { item_name?: string; is_active?: boolean }
  ) => {
    const item = cat.items.find((i) => i.item_code === itemCode);
    if (!item) return;
    const next = { item_name: patch.item_name ?? item.item_name, is_active: patch.is_active ?? item.is_active };
    const res = await run(`item:${itemCode}`, () => adminUpdateMenuItem(itemCode, next), '저장했습니다.', '항목을 저장하지 못했습니다.');
    if (res.ok) {
      setData((prev) =>
        (prev ?? []).map((c) =>
          c.category_code === cat.category_code
            ? { ...c, items: c.items.map((i) => (i.item_code === itemCode ? { ...i, ...next } : i)) }
            : c
        )
      );
      reloadCatalog();
    }
  };

  const moveCategory = async (index: number, delta: number) => {
    const next = move(categories, index, delta);
    if (next === categories) return;
    const res = await run('order', () => adminReorderMenuCategories(next.map((c) => c.category_code)), '순서를 저장했습니다.', '순서를 저장하지 못했습니다.');
    if (res.ok) setData(next.map((c, i) => ({ ...c, display_order: i + 1 })));
  };

  const moveItem = async (cat: AdminMenuCategory, index: number, delta: number) => {
    const items = move(cat.items, index, delta);
    if (items === cat.items) return;
    const res = await run('order', () => adminReorderMenuItems(cat.category_code, items.map((i) => i.item_code)), '순서를 저장했습니다.', '순서를 저장하지 못했습니다.');
    if (res.ok) {
      setData((prev) =>
        (prev ?? []).map((c) =>
          c.category_code === cat.category_code ? { ...c, items: items.map((it, i) => ({ ...it, display_order: i + 1 })) } : c
        )
      );
    }
  };

  return (
    <SectionCard
      title="메뉴 편집"
      description="대시보드 사이드바의 카테고리·항목 이름, 보이기, 순서를 바꿉니다. 바로 반영되며 방문자는 새로고침하면 보입니다."
      actions={
        <>
          <a href="/home" target="_blank" rel="noreferrer" className="h-10 sm:h-9 px-3 inline-flex items-center gap-1.5 rounded-pill text-sm text-muted hover:text-ink hover:bg-surface-soft">
            <ExternalLink className="w-4 h-4" />
            대시보드 열기
          </a>
          <button type="button" onClick={reloadAll} aria-label="새로고침" className="w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-pill text-muted hover:text-ink hover:bg-surface-soft cursor-pointer">
            <RefreshCw className="w-4 h-4" />
          </button>
        </>
      }
    >
      <div className="p-3 sm:p-4 space-y-3">
        <FeedbackLine feedback={feedback} />
        {loading ? (
          <LoadingSpinner message="메뉴를 불러오는 중입니다..." />
        ) : error ? (
          <EmptyState title={error} className="py-10" />
        ) : categories.length === 0 ? (
          <EmptyState title="메뉴가 없습니다." className="py-10" />
        ) : (
          categories.map((cat, ci) => (
            <div key={cat.category_code} className={`rounded-md border border-hairline ${cat.is_active ? '' : 'opacity-70'}`}>
              <div className="flex items-center gap-1 sm:gap-2 p-2 bg-surface-soft rounded-t-md">
                <OrderButtons label={cat.category_name} isFirst={ci === 0} isLast={ci === categories.length - 1} disabled={busy} onMove={(d) => moveCategory(ci, d)} />
                <NameEditor value={cat.category_name} label={`${cat.category_code} 카테고리 이름`} disabled={busy} onSave={(name) => updateCategory(cat, { category_name: name })} />
                <span className="hidden sm:inline font-mono text-[11px] text-subtle shrink-0 w-24 truncate">{cat.category_code}</span>
                <Toggle checked={cat.is_active} label={`${cat.category_name} 보이기`} disabled={busy} onChange={(v) => updateCategory(cat, { is_active: v })} />
              </div>
              {CATEGORY_NOTES[cat.category_code] && (
                <p className="px-3 pt-2 text-[11px] text-muted">{CATEGORY_NOTES[cat.category_code]}</p>
              )}
              {cat.items.length > 0 && (
                <ul className="divide-y divide-hairline">
                  {cat.items.map((item, ii) => (
                    <li key={item.item_code} data-focus={item.item_code} className={`p-2 pl-3 sm:pl-6 scroll-mt-24 ${item.is_active ? '' : 'opacity-60'}`}>
                      <div className="flex items-center gap-1 sm:gap-2">
                        <OrderButtons label={item.item_name} isFirst={ii === 0} isLast={ii === cat.items.length - 1} disabled={busy} onMove={(d) => moveItem(cat, ii, d)} />
                        <NameEditor value={item.item_name} label={`${item.item_code} 항목 이름`} disabled={busy} onSave={(name) => updateItem(cat, item.item_code, { item_name: name })} />
                        <span className="hidden sm:inline font-mono text-[11px] text-subtle shrink-0 w-24 truncate" title={item.item_code}>
                          {item.item_code}
                        </span>
                        <Toggle checked={item.is_active} label={`${item.item_name} 보이기`} disabled={busy} onChange={(v) => updateItem(cat, item.item_code, { is_active: v })} />
                      </div>
                      <MenuDataLine datasets={datasetsByItem.get(item.item_code) ?? []} />
                      {(item.deletable || item.movable) && (
                        <div className="flex flex-wrap items-center gap-2 mt-1.5 sm:pl-[4.5rem]">
                          <span className="h-6 px-2 inline-flex items-center gap-1 rounded-pill border border-hairline text-[11px] text-muted">
                            <Sparkles className="w-3 h-3" />
                            {item.target_type === 'CUSTOM' ? '사용자 지표' : item.target_type === 'MARKET_INDEX' ? '추가한 시장 지수' : '추가한 거시 지표'} ·{' '}
                            <span className="font-mono">{item.target_symbol}</span>
                          </span>
                          {item.movable && (
                            <select
                              aria-label={`${item.item_name} 카테고리 옮기기`}
                              value={item.category_code}
                              disabled={busy}
                              onChange={(e) => moveCustomItem(item, e.target.value)}
                              className={twMerge(SELECT, 'h-9 w-auto min-w-36 text-sm')}
                            >
                              {(item.target_type === 'CUSTOM' ? customTargets : macroTargets).map((c) => (
                                <option key={c.category_code} value={c.category_code}>
                                  {c.category_code === item.category_code ? `위치: ${c.category_name}` : `옮기기 → ${c.category_name}`}
                                </option>
                              ))}
                            </select>
                          )}
                          {item.deletable && (
                            <button
                              type="button"
                              onClick={() => deleteCustomItem(item)}
                              disabled={busy}
                              aria-label={`${item.item_name} 메뉴에서 삭제`}
                              className="w-10 h-10 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-pill text-muted hover:text-red-600 dark:hover:text-red-400 hover:bg-surface-soft disabled:opacity-40 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {optionsFor(cat.category_code).length > 0 && (
                <AddDataItemForm
                  key={optionsFor(cat.category_code).map((o) => `${o.kind}:${o.code}`).join(',')}
                  categoryName={cat.category_name}
                  options={optionsFor(cat.category_code)}
                  disabled={busy}
                  onAdd={(option, name) => addDataItem(cat, option, name)}
                />
              )}
            </div>
          ))
        )}
      </div>
    </SectionCard>
  );
};
