import React, { useMemo } from 'react';
import dayjs from 'dayjs';
import { CircleAlert } from 'lucide-react';
import type { CustomIndicatorPreview, ThemeMode } from '../../types';
import { toInputDate } from '../../utils/formatters';
import { MacroCandleChart } from '../charts/MacroCandleChart';

interface PreviewResultProps {
  preview: CustomIndicatorPreview;
  symbol: string;
  theme: ThemeMode;
}

const TABLE_ROWS = 50;

const formatCell = (v: string | number | null) => {
  if (v === null) return 'NULL';
  if (typeof v === 'number') return v.toLocaleString(undefined, { maximumFractionDigits: 6 });
  return v;
};

// 미리보기 결과: 봉차트(결과 규칙을 지켰을 때) + 원본 행 표 + 오류
export const PreviewResult: React.FC<PreviewResultProps> = ({ preview, symbol, theme }) => {
  const chartData = useMemo(() => preview.candles.map((c) => ({ ...c, value: c.close })), [preview.candles]);
  const lastDate = chartData.length > 0 ? chartData[chartData.length - 1].date : null;
  // 대시보드와 같게 처음엔 최근 6개월만 보이게 (드래그로 과거 확인)
  const visibleFrom = lastDate ? dayjs(toInputDate(lastDate)).subtract(6, 'month').format('YYYYMMDD') : '';

  return (
    <section className="bg-surface border border-hairline rounded-panel shadow-flat p-4 sm:p-5 space-y-3 min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="font-display text-sm font-semibold tracking-tight">미리보기</h3>
        <p className="text-[11px] text-muted">
          <span className="num">{preview.row_count.toLocaleString()}</span>행
          {preview.truncated && ' (최대 행 수에서 잘림)'} · <span className="num">{preview.elapsed_ms.toLocaleString()}</span>ms
          {lastDate && (
            <>
              {' · '}
              <span className="num">
                {chartData[0].date} ~ {lastDate}
              </span>
            </>
          )}
        </p>
      </div>

      {preview.error && (
        <div
          role="alert"
          className="flex gap-2 rounded-md border border-red-500/40 bg-red-500/5 px-3 py-2.5 text-xs text-red-700 dark:text-red-300"
        >
          <CircleAlert className="w-4 h-4 shrink-0 mt-px" />
          <p className="whitespace-pre-wrap break-words min-w-0">{preview.error}</p>
        </div>
      )}

      {preview.ok && chartData.length > 0 && (
        <MacroCandleChart
          data={chartData}
          symbol={symbol}
          visibleFrom={visibleFrom}
          visibleTo={lastDate ?? undefined}
          resetKey={`${symbol}:${preview.row_count}:${lastDate}`}
          theme={theme}
        />
      )}
      {preview.ok && chartData.length === 0 && <p className="text-xs text-muted">결과 행이 없습니다.</p>}

      {preview.columns.length > 0 && preview.rows.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] text-muted">
            원본 결과 앞 {Math.min(TABLE_ROWS, preview.rows.length)}행 (정렬 전)
          </p>
          <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-md border border-hairline">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-surface-soft">
                <tr>
                  {preview.columns.map((col) => (
                    <th
                      key={col}
                      className={`px-3 py-2 font-medium text-muted whitespace-nowrap ${
                        typeof preview.rows[0]?.[col] === 'number' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {preview.rows.slice(0, TABLE_ROWS).map((row, i) => (
                  <tr key={i}>
                    {preview.columns.map((col) => (
                      <td
                        key={col}
                        className={`px-3 py-1.5 whitespace-nowrap font-mono ${
                          typeof row[col] === 'number' ? 'num text-right' : ''
                        } ${row[col] === null ? 'text-subtle' : 'text-ink'}`}
                      >
                        {formatCell(row[col] ?? null)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
};
