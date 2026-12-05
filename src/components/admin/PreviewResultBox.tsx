import React from 'react';
import type { PreviewState } from './usePreviewRequest';
import { formatYmd } from './catalogUi';

export const CADENCE_LABEL: Record<string, string> = { D: '일간', W: '주간', M: '월간', Q: '분기', Y: '연간', '?': '알 수 없음' };

// 미리보기 진행·오류·결과 (previewKey 가 다르면 지난 결과라 숨김)
export const PreviewResultBox: React.FC<{ preview: PreviewState; previewKey: string }> = ({ preview, previewKey }) => {
  if (preview.state === 'waiting') {
    return (
      <p role="status" className="text-xs text-muted">
        {preview.slow ? '아직 대기 중입니다. 배치 워커가 다른 작업(과거 데이터 수집 등)을 처리 중이거나 꺼져 있을 수 있습니다...' : '배치 워커가 값을 조회하는 중입니다 (저장하지 않음)...'}
      </p>
    );
  }
  if (preview.state === 'error') {
    return (
      <p role="alert" className="text-xs text-red-600 dark:text-red-400">
        {preview.message}
      </p>
    );
  }
  if (preview.state !== 'done' || preview.key !== previewKey) return null;
  const { result } = preview;
  return (
    <div className="rounded-md border border-hairline p-3 space-y-2">
      {result.count === 0 ? (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          값이 없습니다. 코드를 확인하세요. 값이 없는 코드는 저장할 수 없습니다.
        </p>
      ) : (
        <>
          <p className="text-xs text-ink">
            <span className="num">{result.count}</span>건 · {CADENCE_LABEL[result.cadence] ?? result.cadence} ·{' '}
            <span className="num">
              {formatYmd(result.first_date)} ~ {formatYmd(result.latest_date)}
            </span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {result.points.map((p) => (
              <span key={p.date} className="h-6 px-2 inline-flex items-center gap-1 rounded-pill border border-hairline text-[11px] text-muted num">
                {formatYmd(p.date).slice(2)} <span className="text-ink">{Number(p.value).toLocaleString(undefined, { maximumFractionDigits: 4 })}</span>
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
