import { twMerge } from 'tailwind-merge';
import React, { useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { adminGetDbSchema, getApiErrorMessage, isUnauthorizedError } from '../../api/client';
import type { DbSchemaTable } from '../../types';
import { INPUT } from './adminStyles';

interface SqlHelpPanelProps {
  onInsertSql: (sql: string) => void;
  onUnauthorized: () => void;
}

const EXAMPLES: { title: string; desc: string; sql: string }[] = [
  {
    title: '원화 환산 나스닥',
    desc: '두 지표를 날짜로 묶어 곱하기',
    sql: `-- 나스닥 지수 × 원/달러 환율
SELECT n.date,
       n.open * f.close AS open,
       n.high * f.close AS high,
       n.low * f.close AS low,
       n.close * f.close AS close
FROM macro_indicators n
JOIN macro_indicators f
  ON f.date = n.date AND f.symbol = 'USDKRW' AND f.period_type = 'D'
WHERE n.symbol = '^IXIC' AND n.period_type = 'D'`,
  },
  {
    title: '한·미 금리차',
    desc: '값이 하나인 지표는 같은 값을 네 컬럼에',
    sql: `-- 미국채 10년 - 한국 국고채 3년 (%p)
SELECT u.date,
       u.close - k.close AS open,
       u.close - k.close AS high,
       u.close - k.close AS low,
       u.close - k.close AS close
FROM macro_indicators u
JOIN macro_indicators k
  ON k.date = u.date AND k.symbol = 'KR_BOND_3Y' AND k.period_type = 'D'
WHERE u.symbol = 'US10Y' AND u.period_type = 'D'`,
  },
  {
    title: '외국인 누적 순매수',
    desc: '창 함수로 누적합',
    sql: `-- 코스피 외국인 누적 순매수 (억원, 매수 - 매도)
SELECT dt AS date,
       SUM(foreigner_net_buy - foreigner_net_sell) OVER (ORDER BY dt) / 1e8 AS open,
       SUM(foreigner_net_buy - foreigner_net_sell) OVER (ORDER BY dt) / 1e8 AS high,
       SUM(foreigner_net_buy - foreigner_net_sell) OVER (ORDER BY dt) / 1e8 AS low,
       SUM(foreigner_net_buy - foreigner_net_sell) OVER (ORDER BY dt) / 1e8 AS close
FROM tb_investor_net
WHERE market_type = 'KOSPI' AND period_type = 'D'`,
  },
];

// SQL 작성 도우미: 결과 규칙, 예시 SQL, 읽기 전용 계정으로 볼 수 있는 테이블·컬럼
export const SqlHelpPanel: React.FC<SqlHelpPanelProps> = ({ onInsertSql, onUnauthorized }) => {
  const [open, setOpen] = useState(false);
  const [tables, setTables] = useState<DbSchemaTable[] | null>(null);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [loadingSchema, setLoadingSchema] = useState(false);
  const [query, setQuery] = useState('');

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && tables === null && !loadingSchema) {
      setLoadingSchema(true);
      adminGetDbSchema()
        .then((res) => {
          if (res.ok) {
            setTables(res.tables);
            setSchemaError(null);
          } else {
            setSchemaError(res.error ?? '테이블 목록을 불러오지 못했습니다.');
          }
        })
        .catch((err: unknown) => {
          if (isUnauthorizedError(err)) {
            onUnauthorized();
            return;
          }
          console.error('DB 스키마 조회 실패:', err);
          setSchemaError(getApiErrorMessage(err, '테이블 목록을 불러오지 못했습니다.'));
        })
        .finally(() => setLoadingSchema(false));
    }
  };

  const filtered = useMemo(() => {
    if (!tables) return [];
    const q = query.trim().toLowerCase();
    if (!q) return tables;
    return tables.filter(
      (t) => t.table_name.toLowerCase().includes(q) || t.columns.some((c) => c.column_name.toLowerCase().includes(q))
    );
  }, [tables, query]);

  const confirmInsert = (sql: string) => {
    if (window.confirm('지금 SQL을 예시로 바꿀까요?')) onInsertSql(sql);
  };

  return (
    <div className="rounded-md border border-hairline">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="w-full min-h-10 px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <span className="text-xs text-muted">
          <span className="font-medium text-ink">작성 규칙</span> · 결과 컬럼{' '}
          <code className="font-mono text-ink">date, open, high, low, close</code> (날짜당 1행) · 예시와 테이블 목록
        </span>
        <ChevronDown className={`w-4 h-4 text-muted shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t border-hairline p-3 space-y-4">
          <ul className="text-xs text-muted space-y-1 list-disc pl-4">
            <li>SELECT 또는 WITH로 시작하는 조회문 한 개만 쓸 수 있습니다. 실행 시간 10초, 최대 20,000행.</li>
            <li>
              <code className="font-mono">date</code>는 DATE 또는 'YYYYMMDD' 문자열 모두 됩니다. 같은 날짜가 두 번 나오면 오류입니다.
            </li>
            <li>값이 하나뿐인 지표는 같은 값을 open·high·low·close에 모두 넣으세요.</li>
            <li>주봉·월봉은 일봉 결과로 자동 집계됩니다. 일봉 기준으로만 작성하세요.</li>
          </ul>

          <div className="space-y-2">
            <p className="text-xs font-medium text-ink">예시 SQL</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.title}
                  type="button"
                  onClick={() => confirmInsert(ex.sql)}
                  className="text-left rounded-md border border-hairline px-3 py-2 min-h-14 hover:border-ink cursor-pointer"
                >
                  <span className="block text-xs font-medium text-ink">{ex.title}</span>
                  <span className="block text-[11px] text-muted">{ex.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-ink">쓸 수 있는 테이블·VIEW</p>
            {loadingSchema && <p className="text-xs text-muted">불러오는 중...</p>}
            {schemaError && <p className="text-xs text-red-600 dark:text-red-400">{schemaError}</p>}
            {tables && (
              <>
                <div className="relative">
                  <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="테이블·컬럼 이름 검색"
                    className={twMerge(INPUT, 'pl-9')}
                  />
                </div>
                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {filtered.map((t) => (
                    <div key={t.table_name}>
                      <p className="font-mono text-xs text-ink">{t.table_name}</p>
                      <p className="font-mono text-[11px] text-muted break-words leading-relaxed">
                        {t.columns.map((c) => `${c.column_name}:${c.data_type}`).join('  ')}
                      </p>
                    </div>
                  ))}
                  {filtered.length === 0 && <p className="text-xs text-muted">검색 결과가 없습니다.</p>}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
