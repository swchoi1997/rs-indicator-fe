// 주식 기도원 PC 조작법 안내 (TODO 107): 왼쪽 아래 작은 카드. 한 줄에 조작 하나 (키 칸 + 동작), ✕ 로 접으면 작은 버튼.
// 접은 상태는 이 브라우저에 기억. 카드 글자는 클릭을 막지 않음 (장면 클릭 = 영차), 버튼만 눌림
import React, { useState } from 'react';
import { Keyboard, X } from 'lucide-react';

const GUIDE_KEY = 'temple.controlsGuide';

/** 조작 하나: 키보드 키(칸으로) 또는 마우스 동작(글자로) */
interface Control {
  keys?: readonly string[];
  mouse?: string;
  action: string;
}

const CONTROLS: readonly Control[] = [
  { keys: ['W', 'A', 'S', 'D'], action: '이동' },
  { keys: ['Space'], action: '점프' },
  { mouse: '드래그', action: '카메라 돌리기' },
  { mouse: '휠', action: '확대·축소' },
  { mouse: '클릭', action: '영차' },
  { mouse: '팻말 클릭', action: '차트 보기' },
  { mouse: '발판 1초', action: '순간이동' },
  { keys: ['B'], action: '자동 108배' },
  { keys: ['F'], action: '전체화면' },
  { keys: ['Enter'], action: '채팅' },
];

/** 펼쳐 둘까 (기억이 없거나 못 읽으면 펼침) */
const readOpen = (): boolean => {
  try {
    return localStorage.getItem(GUIDE_KEY) !== 'closed';
  } catch (err) {
    console.error('기도원 조작법 안내 기억을 읽지 못했습니다:', err);
    return true;
  }
};

const writeOpen = (open: boolean) => {
  try {
    localStorage.setItem(GUIDE_KEY, open ? 'open' : 'closed');
  } catch (err) {
    console.error('기도원 조작법 안내 기억을 저장하지 못했습니다:', err);
  }
};

function Key({ label }: { label: string }) {
  return (
    <kbd className="inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-sm border border-hairline border-b-2 bg-surface px-1 font-sans text-[10px] font-medium leading-none text-ink">
      {label}
    </kbd>
  );
}

/** chat: 채팅이 켜져 있을 때만 'Enter 채팅' 줄을 보임 */
export function TempleControlsGuide({ chat, className = '' }: { chat: boolean; className?: string }) {
  const [open, setOpen] = useState(readOpen);

  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    // 버튼에 초점이 남으면 스페이스(점프)·Enter(채팅)가 이 버튼을 다시 누름
    e.currentTarget.blur();
    setOpen((v) => {
      writeOpen(!v);
      return !v;
    });
  };

  if (!open) {
    return (
      <div className={`pointer-events-none ${className}`}>
        <button
          type="button"
          onClick={toggle}
          aria-label="조작법 펼치기"
          aria-expanded={false}
          className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-pill border border-hairline bg-canvas/85 px-2.5 text-[11px] font-medium text-ink shadow-sm backdrop-blur-sm hover:border-ink cursor-pointer"
        >
          <Keyboard size={13} aria-hidden="true" />
          조작법
        </button>
      </div>
    );
  }

  return (
    <section aria-label="조작법" className={`pointer-events-none w-[10.5rem] rounded-md border border-hairline bg-canvas/85 px-2.5 pb-2 pt-1 shadow-sm backdrop-blur-sm ${className}`}>
      <div className="flex items-center justify-between">
        <h2 className="text-[11px] font-semibold text-ink">조작법</h2>
        <button
          type="button"
          onClick={toggle}
          aria-label="조작법 접기"
          aria-expanded={true}
          className="pointer-events-auto -mr-1.5 rounded-md p-1.5 text-muted hover:text-ink cursor-pointer"
        >
          <X size={12} aria-hidden="true" />
        </button>
      </div>
      <dl className="grid grid-cols-[auto_1fr] items-center gap-x-2.5 gap-y-0.5">
        {CONTROLS.filter((c) => chat || c.action !== '채팅').map((c) => (
          <React.Fragment key={c.action}>
            <dt className="flex gap-0.5">{c.keys ? c.keys.map((k) => <Key key={k} label={k} />) : <span className="text-[10px] font-medium text-ink">{c.mouse}</span>}</dt>
            <dd className="text-[11px] text-muted">{c.action}</dd>
          </React.Fragment>
        ))}
      </dl>
    </section>
  );
}
