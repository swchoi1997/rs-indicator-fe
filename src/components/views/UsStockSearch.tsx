// 미국 증시 '다른 종목 보기' 찾기 칸 (TODO 027)
// 티커·영문 이름으로 미국 종목 목록(stock_listing)을 찾고, 고르면 onPick. 고른 종목은 저장하지 않음
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import { searchUsStocks } from '../../api/client';
import type { UsStockSearchItem } from '../../api/types';
import { SEARCH_MAX_LENGTH, moveActive, searchNote, searchQuery, type SearchState } from './usStockSearchModel';

const DEBOUNCE_MS = 300;

interface UsStockSearchProps {
  onPick: (item: UsStockSearchItem) => void;
  /** 처음 그릴 때 찾기 칸에 포커스 (마우스가 있는 기기만. 휴대폰에서 키보드가 바로 뜨지 않게) */
  autoFocus?: boolean;
}

export function UsStockSearch({ onPick, autoFocus = false }: UsStockSearchProps) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<SearchState>('idle');
  const [items, setItems] = useState<UsStockSearchItem[]>([]);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const q = searchQuery(text);

  // 입력이 바뀌면 잠깐 기다렸다 찾음. 이전 요청은 취소하고 늦게 온 응답은 버림
  useEffect(() => {
    if (!q) {
      setState('idle');
      setItems([]);
      setActive(-1);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setState('loading');
    const timer = window.setTimeout(() => {
      searchUsStocks(q, controller.signal)
        .then((data) => {
          if (cancelled) return;
          setItems(data.items);
          setActive(data.items.length > 0 ? 0 : -1);
          setState('done');
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          console.error('미국 종목 찾기 실패:', err);
          setItems([]);
          setActive(-1);
          setState('error');
        });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  useEffect(() => {
    if (autoFocus && window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus();
  }, [autoFocus]);

  // 바깥을 누르면 후보 닫기
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && e.target instanceof Node && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const pick = (item: UsStockSearchItem) => {
    onPick(item);
    setText('');
    setOpen(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setActive((cur) => moveActive(cur, items.length, e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter') {
      const item = items[active];
      if (open && item) {
        e.preventDefault();
        pick(item);
      }
    } else if (e.key === 'Escape') {
      if (open) setOpen(false);
      else setText('');
    }
  };

  const note = searchNote(state, items.length);
  const showList = open && q !== '' && (items.length > 0 || note !== null);
  const activeId = active >= 0 && items[active] ? `${listId}-${active}` : undefined;

  return (
    <div ref={boxRef} className="relative w-full sm:max-w-sm">
      <label className="flex items-center gap-2 h-11 sm:h-9 px-3 rounded-pill border border-hairline bg-surface-soft focus-within:border-[#0075de] transition-colors">
        <Search className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
        <span className="sr-only">다른 미국 종목 찾기</span>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList ? activeId : undefined}
          value={text}
          maxLength={SEARCH_MAX_LENGTH}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="티커나 영문 이름 (예: AAPL, apple)"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-base sm:text-sm text-ink placeholder:text-muted outline-none"
        />
        {text && (
          <button
            type="button"
            onClick={() => {
              setText('');
              setOpen(false);
            }}
            aria-label="찾기 지우기"
            className="w-8 h-8 sm:w-6 sm:h-6 -mr-1 flex items-center justify-center rounded-full text-muted hover:text-ink hover:bg-hairline cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </label>

      {showList && (
        <div className="absolute z-30 left-0 right-0 top-full mt-1.5 rounded-input border border-hairline bg-surface shadow-flat overflow-hidden">
          {items.length > 0 && (
            <ul id={listId} role="listbox" aria-label="미국 종목 후보" className="max-h-72 overflow-y-auto py-1">
              {items.map((item, i) => (
                <li
                  key={item.stock_code}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  // 입력 칸 포커스를 잃지 않게 mousedown 기본 동작을 막고 click 으로 고름
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(item)}
                  className={`min-h-11 sm:min-h-9 px-3 py-1.5 flex items-center gap-3 cursor-pointer ${
                    i === active ? 'bg-surface-soft' : ''
                  }`}
                >
                  <span className="w-14 shrink-0 font-mono text-sm font-semibold text-ink">{item.stock_code}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{item.stock_name}</span>
                  <span className="shrink-0 text-[11px] text-muted">{item.market}</span>
                </li>
              ))}
            </ul>
          )}
          {note && (
            <p role="status" className="px-3 py-2.5 text-xs text-muted">
              {note}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
