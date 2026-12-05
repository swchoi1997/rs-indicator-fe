import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CircleAlert, CircleCheck, CircleDashed, Plus, RefreshCw } from 'lucide-react';
import { adminListCustomIndicators, getApiErrorMessage, isUnauthorizedError } from '../../api/client';
import type { CustomIndicator, ThemeMode } from '../../types';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { EmptyState } from '../common/EmptyState';
import { CustomIndicatorEditor } from './CustomIndicatorEditor';
import { BTN_PRIMARY } from './adminStyles';
import { MenuLinkBadge } from './menuLink';

interface CustomIndicatorAdminProps {
  theme: ThemeMode;
  onUnauthorized: () => void;
}

// 선택 상태: null = 목록만, 'NEW' = 새 지표, 그 외 = 지표 코드
type Selection = string | null;

const StatusBadge: React.FC<{ item: CustomIndicator }> = ({ item }) => {
  if (item.last_status === 'SUCCESS') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
        <CircleCheck className="w-3 h-3" />
        <span className="num">{(item.last_row_count ?? 0).toLocaleString()}</span>행
      </span>
    );
  }
  if (item.last_status === 'FAILED') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400">
        <CircleAlert className="w-3 h-3" />
        계산 실패
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-subtle">
      <CircleDashed className="w-3 h-3" />
      계산 전
    </span>
  );
};

export const CustomIndicatorAdmin: React.FC<CustomIndicatorAdminProps> = ({ theme, onUnauthorized }) => {
  const [items, setItems] = useState<CustomIndicator[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Selection>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    adminListCustomIndicators()
      .then((rows) => {
        if (cancelled) return;
        setItems(rows);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isUnauthorizedError(err)) {
          onUnauthorized();
          return;
        }
        console.error('사용자 지표 목록 조회 실패:', err);
        setError(getApiErrorMessage(err, '사용자 지표 목록을 불러오지 못했습니다.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, onUnauthorized]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  // 저장·삭제 후 목록 갱신 (새로 만든 지표는 선택 유지)
  const handleSaved = useCallback(
    (code: string) => {
      setSelected(code);
      reload();
    },
    [reload]
  );
  const handleDeleted = useCallback(() => {
    setSelected(null);
    reload();
  }, [reload]);

  const list = (
    <section className="bg-surface border border-hairline rounded-panel shadow-flat overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-hairline">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold tracking-tight">사용자 지표</h2>
          <p className="text-[11px] text-muted">대시보드에 보이려면 메뉴 편집에서 메뉴로 추가하세요.</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={reload}
            aria-label="목록 새로고침"
            className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-pill text-muted hover:text-ink hover:bg-surface-soft cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setSelected('NEW')} className={BTN_PRIMARY}>
            <Plus className="w-4 h-4" />새 지표
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner message="목록을 불러오는 중입니다..." />
      ) : error ? (
        <EmptyState title={error} className="py-10" />
      ) : items.length === 0 ? (
        <EmptyState
          title="아직 만든 지표가 없습니다."
          description="'새 지표'로 SQL을 작성해 보세요."
          className="py-10"
        />
      ) : (
        <ul className="divide-y divide-hairline">
          {items.map((item) => {
            const active = selected === item.code;
            return (
              <li key={item.code}>
                <button
                  type="button"
                  onClick={() => setSelected(item.code)}
                  aria-current={active ? 'true' : undefined}
                  className={`w-full text-left px-4 py-3 min-h-14 flex flex-col gap-1 cursor-pointer ${
                    active ? 'bg-surface-soft' : 'hover:bg-surface-soft'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-ink truncate">{item.name}</span>
                    <MenuLinkBadge link={item.menu_item} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-muted truncate">{item.code}</span>
                    <StatusBadge item={item} />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] items-start">
      {/* 모바일: 목록과 편집 화면을 번갈아 보여줌 */}
      <div className={selected ? 'hidden lg:block' : ''}>{list}</div>

      {selected ? (
        <div className="min-w-0 space-y-3">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="lg:hidden h-10 px-2 -ml-2 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            목록으로
          </button>
          <CustomIndicatorEditor
            key={selected}
            code={selected === 'NEW' ? null : selected}
            theme={theme}
            onSaved={handleSaved}
            onDeleted={handleDeleted}
            onChanged={reload}
            onUnauthorized={onUnauthorized}
          />
        </div>
      ) : (
        <div className="hidden lg:block">
          <EmptyState
            title="왼쪽에서 지표를 고르거나 새 지표를 만드세요."
            description="SQL 결과 컬럼: date, open, high, low, close"
          />
        </div>
      )}
    </div>
  );
};
