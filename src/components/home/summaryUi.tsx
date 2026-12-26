// 전체 요약 공용 조각 (TODO 125): 카드, 한 줄 값, 영역 상태, 눌러서 이동하는 제목
import React from 'react';
import { ChevronRight } from 'lucide-react';
import { Sparkline } from '../Sparkline';
import { formatQuoteChange, formatSummaryValue, indexNav, MACRO_SYMBOLS, SUMMARY_INDEX_CODES, type Quote } from './homeModel';
import { CARD, FOCUS, SectionError, Skeleton, toneClass } from './homeUi';
import type { Section, SeriesMap, StockList, StockRow } from './useSummaryData';

export type Nav = (categoryCode: string, itemCode: string, symbol?: string) => void;

export interface MarketViewProps {
  onNavigate: Nav;
  onRetry: () => void;
}

export const Card: React.FC<{ className?: string; children: React.ReactNode }> = ({ className = '', children }) => (
  <section className={`min-w-0 px-4 py-3 sm:p-5 ${CARD} ${className}`}>{children}</section>
);

export const CardTitle: React.FC<{ children: React.ReactNode; note?: string }> = ({ children, note }) => (
  <div className="flex items-baseline justify-between gap-3 mb-1.5">
    <h2 className="text-[15px] font-semibold text-ink">{children}</h2>
    {note && <span className="text-[13px] text-muted shrink-0">{note}</span>}
  </div>
);

/** 제목을 누르면 해당 화면으로 */
export const TitleLink: React.FC<{ onClick: () => void; children: React.ReactNode }> = ({ onClick, children }) => (
  <button type="button" onClick={onClick} className={`group min-h-11 -mt-2 -mb-2 sm:my-0 sm:min-h-0 inline-flex items-center gap-0.5 text-left leading-tight text-[15px] font-semibold text-ink cursor-pointer ${FOCUS}`}>
    {children}
    <ChevronRight aria-hidden className="w-4 h-4 text-muted group-hover:text-ink" />
  </button>
);

/** 불러오는 중 / 오류 / 빈 값 / 내용. 오류여도 전에 받은 값이 있으면 함께 보여 줌 */
export function SectionBody<T>({ section, what, onRetry, skeleton, empty = <NoData />, children }: { section: Section<T>; what: string; onRetry: () => void; skeleton: string; empty?: React.ReactNode; children: (data: T) => React.ReactNode }) {
  return (
    <>
      {section.status === 'loading' && <Skeleton className={`block w-full ${skeleton}`} />}
      {section.data !== null && children(section.data)}
      {section.status === 'ok' && section.data === null && empty}
      {section.status === 'error' && <SectionError what={what} onRetry={onRetry} />}
    </>
  );
}

export const NoData: React.FC = () => <p className="text-sm text-muted py-2">데이터가 없습니다.</p>;

export const Change: React.FC<{ quote: Quote; className?: string }> = ({ quote, className = '' }) => {
  const text = formatQuoteChange(quote);
  return <span className={`num ${text === '변동 없음' ? 'text-muted' : toneClass(quote.change)} ${className}`}>{text}</span>;
};

const NEUTRAL_LINE = 'var(--text-subtle)';

/** 이름 · (30일 선) · 값과 변화 한 줄 */
export const ValueRow: React.FC<{ name: React.ReactNode; sub?: string; sparkline?: number[]; value: string; note: React.ReactNode; onClick: () => void }> = ({ name, sub, sparkline, value, note, onClick }) => (
  <li className="border-t border-hairline first:border-t-0">
    <button type="button" onClick={onClick} className={`w-full min-h-12 sm:min-h-14 py-1.5 sm:py-2 flex items-center gap-3 text-left rounded-sm hover:bg-surface-soft cursor-pointer ${FOCUS}`}>
      <span className="flex-1 min-w-0 text-[15px] text-ink">
        {name}
        {sub && <span className="block text-xs text-muted">{sub}</span>}
      </span>
      {sparkline && sparkline.length > 1 && <Sparkline data={sparkline} width={72} height={28} color={NEUTRAL_LINE} strokeWidth={1.75} showDot />}
      <span className="shrink-0 min-w-[92px] text-right">
        <span className="block text-[15px] font-semibold text-ink num">{value}</span>
        <span className="block text-xs">{note}</span>
      </span>
    </button>
  </li>
);

const titleOf = (code: string): string =>
  SUMMARY_INDEX_CODES.find((i) => i.code === code)?.name ?? MACRO_SYMBOLS.find((m) => m.symbol === code)?.name ?? code;

/** 값이 없는 줄: 이름과 이동은 그대로 둠 */
export const NO_VALUE = { value: '-', note: <span className="text-muted">데이터가 없습니다.</span> };

/** 지수·거시 여러 줄 (30일 흐름). 일부만 못 받아도 그 줄은 남아 눌러서 이동할 수 있음 */
export const QuoteRows: React.FC<{ codes: string[]; section: Section<SeriesMap>; kind: 'MARKET' | 'MACRO'; what: string; onNavigate: Nav; onRetry: () => void }> = ({ codes, section, kind, what, onNavigate, onRetry }) => {
  if (section.status === 'loading') return <Skeleton className="block w-full h-28" />;
  return (
    <>
      <ul>
        {codes.map((code) => {
          const quote = section.data?.[code]?.quote;
          const nav = kind === 'MARKET' ? indexNav(code) : { item: code, symbol: code };
          return (
            <ValueRow
              key={code}
              name={quote?.title ?? titleOf(code)}
              sparkline={quote?.sparkline}
              value={quote ? formatSummaryValue(quote.value, code) : NO_VALUE.value}
              note={quote ? <Change quote={quote} /> : NO_VALUE.note}
              onClick={() => onNavigate(kind, nav.item, nav.symbol)}
            />
          );
        })}
      </ul>
      {section.status === 'error' && <SectionError what={what} onRetry={onRetry} />}
    </>
  );
};

const stockNote = (row: StockRow): React.ReactNode => {
  if (row.price === null) return <span className="text-muted">시세 준비 중</span>;
  if (row.changePct === null) return null;
  return <span className={`num ${toneClass(row.changePct)}`}>{formatQuoteChange({ code: row.code, change: row.changePct, changePct: row.changePct })}</span>;
};

export const StockCard: React.FC<{ section: Section<StockList>; market: 'KR' | 'US' } & MarketViewProps> = ({ section, market, onNavigate, onRetry }) => {
  const note = section.data?.isSample ? '예시 종목' : market === 'KR' ? '30일 흐름' : undefined;
  const price = (v: number) => (market === 'KR' ? `${Math.round(v).toLocaleString()}원` : `$${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  return (
    <Card>
      <CardTitle note={note}>관심 종목</CardTitle>
      <SectionBody section={section} what="관심 종목" onRetry={onRetry} skeleton="h-40">
        {({ rows }) => (
          <ul>
            {rows.map((r) => (
              <ValueRow
                key={r.code}
                name={r.name}
                sparkline={r.sparkline}
                value={r.price === null ? '-' : price(r.price)}
                note={stockNote(r)}
                onClick={() => onNavigate(market === 'KR' ? 'STOCK' : 'STOCK_US', r.code, r.code)}
              />
            ))}
          </ul>
        )}
      </SectionBody>
    </Card>
  );
};

/** 둘 중 하나 고르기 (시장, 지수) */
export function Segmented<T extends string>({ label, options, value, onChange, small = false, fill = !small }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void; small?: boolean; /** 모바일에서 가로를 꽉 채움 */ fill?: boolean }) {
  return (
    <div role="group" aria-label={label} className={`inline-flex p-[3px] rounded-[12px] bg-surface-soft ${fill ? 'w-full sm:w-auto' : ''}`}>
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`h-11 rounded-[9px] cursor-pointer whitespace-nowrap ${fill ? 'flex-1 sm:flex-none' : ''} ${small ? 'sm:h-9 px-3 text-[13px]' : 'px-4 text-[15px]'} ${FOCUS} ${
            value === key ? 'bg-surface dark:bg-canvas text-ink font-semibold' : 'text-muted hover:text-ink'
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** 큰 지수 값. 누르면 지수 화면으로. name 은 값 왼쪽에 (휴대폰은 자리가 좁아 값 위에) */
export const HeroValue: React.FC<{ quote: Quote; name?: string; onNavigate: Nav }> = ({ quote, name, onNavigate }) => {
  const nav = indexNav(quote.code);
  return (
    <button type="button" onClick={() => onNavigate('MARKET', nav.item, nav.symbol)} aria-label={`${quote.title} 자세히 보기`} className={`group text-left rounded-md cursor-pointer ${FOCUS}`}>
      <span className="sm:flex sm:items-baseline sm:gap-2.5">
        {name && <span className="block text-[17px] sm:text-[26px] leading-tight font-bold tracking-tight text-ink">{name}</span>}
        <span className="flex items-center text-[32px] sm:text-[38px] leading-tight font-bold tracking-tight text-ink num">
          {formatSummaryValue(quote.value, quote.code)}
          <ChevronRight aria-hidden className="w-5 h-5 ml-1 text-muted group-hover:text-ink" />
        </span>
      </span>
      <span className="font-semibold text-[15px]">
        <Change quote={quote} />{' '}
        <span className={`num ${toneClass(quote.change)}`}>
          {quote.change > 0 ? '+' : ''}
          {quote.change.toFixed(2)}
        </span>
      </span>
    </button>
  );
};
