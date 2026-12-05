// 미국 증시 '다른 종목 보기' 메뉴 화면 (TODO 029)
// 관심 종목 밖 미국 종목을 찾아 TradingView 차트로 봄. 고른 종목은 주소 symbol('NASDAQ:AAPL')에만 남음 (목록 저장 없음)
import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { searchUsStocks } from '../../api/client';
import type { UsStockSearchItem } from '../../api/types';
import type { ThemeMode } from '../../types';
import { getSyncBadgeText, US_OTHER_ITEM } from '../../constants/menu';
import { TradingViewChart } from './TradingViewChart';
import { tvSymbol } from './tradingViewModel';
import { UsStockSearch } from './UsStockSearch';
import { parseUsSymbol, pickResult, toUsSymbol } from './usStockSearchModel';

interface UsOtherStockViewProps {
  /** 주소의 symbol. 고르기 전에는 'US_OTHER' (찾기만 보임) */
  symbol: string;
  /** 관심 종목(기본 종목) 코드. 찾기에서 이 종목을 고르면 그 메뉴로 이동 */
  defaultCodes: string[];
  theme: ThemeMode;
  onNavigate: (itemCode: string, symbol: string) => void;
}

export function UsOtherStockView({ symbol, defaultCodes, theme, onNavigate }: UsOtherStockViewProps) {
  const parsed = parseUsSymbol(symbol);
  const key = parsed ? toUsSymbol(parsed.market, parsed.code) : null;
  const market = parsed?.market ?? null;
  const code = parsed?.code ?? null;
  // 종목 이름: 찾기에서 고르면 바로 알고, 주소로 바로 들어오면(새로고침·공유 링크) 찾기 API로 다시 찾음 (null = 못 찾음)
  const [known, setKnown] = useState<{ key: string; name: string | null } | null>(null);
  const knownKey = known?.key ?? null;
  const name = key !== null && known?.key === key ? known.name : undefined;

  useEffect(() => {
    if (!key || !market || !code || knownKey === key) return;
    let cancelled = false;
    const controller = new AbortController();
    searchUsStocks(code, controller.signal, 5)
      .then((data) => {
        if (cancelled) return;
        const found = data.items.find((it) => it.stock_code.toUpperCase() === code && it.market.toUpperCase() === market);
        setKnown({ key, name: found?.stock_name ?? null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        console.error('미국 종목 이름 찾기 실패:', err);
        setKnown({ key, name: null });
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [key, market, code, knownKey]);

  const onPick = (item: UsStockSearchItem) => {
    const result = pickResult(item, defaultCodes);
    if (result.kind === 'default') {
      onNavigate(result.code, result.code);
      return;
    }
    const next = toUsSymbol(result.stock.market, result.stock.code);
    setKnown({ key: next, name: result.stock.name });
    onNavigate(US_OTHER_ITEM, next);
  };

  return (
    <div className="bg-surface rounded-panel p-3 sm:p-5 border border-hairline space-y-3 sm:space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-ink truncate">
            {parsed ? name ?? parsed.code : '다른 미국 종목 보기'}
          </h2>
          {parsed ? (
            <p className="text-xs text-muted">
              <span className="font-mono">{parsed.code}</span> · {parsed.market}
            </p>
          ) : (
            <p className="text-xs text-muted">티커나 영문 이름으로 찾아 보세요. 한글 이름과 일부 ETF는 찾을 수 없습니다.</p>
          )}
        </div>
        {parsed && (
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-muted min-w-0 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 shrink-0" />
            <span className="truncate">{getSyncBadgeText('STOCK_US', US_OTHER_ITEM)}</span>
          </div>
        )}
      </div>

      <UsStockSearch onPick={onPick} autoFocus={!parsed} />

      <div className="pt-3 sm:pt-4 border-t border-hairline">
        {parsed ? (
          <TradingViewChart symbol={tvSymbol(parsed.market, parsed.code)} theme={theme} />
        ) : (
          <div className="h-56 sm:h-72 rounded-input border border-dashed border-hairline flex flex-col items-center justify-center gap-2 text-center px-4">
            <Search className="w-5 h-5 text-muted" aria-hidden="true" />
            <p className="text-sm text-muted">찾은 종목의 차트가 여기에 나옵니다.</p>
          </div>
        )}
      </div>
    </div>
  );
}
