// 주식 기도원 채팅 창 (TODO 093). 저장하지 않는다: 받은 줄은 TempleView 의 ChatRing(최근 100줄, 메모리)에만 있다.
// side = PC 평소 스테이지 오른쪽, overlay = 휴대폰에서 장면 위에 여는 창,
// float = PC 전체화면에서 장면 위 오른쪽에 투명하게 뜨는 창 (TODO 101 D4, 전 098): 옅은 막, 글자 그림자, 마우스·입력 중엔 조금 진하게. 흐림(blur)은 WebGL 위라 쓰지 않음.
// 줄마다 말한 사람의 구역(국내관·미국관·회랑·앞마당)을 작게 붙임 (TODO 101 D2).
import React, { useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, SendHorizontal, X } from 'lucide-react';
import { CHAT_MAX_CHARS, chatLength, type ChatEntry } from './templeModel';
import { ZONE_LABEL } from './templeWorld';

/** ready = 보낼 수 있음, waiting = 입장 전·다시 연결 중·대기열, off = 관리자가 채팅을 끔 */
export type ChatStatus = 'ready' | 'waiting' | 'off';

interface Props {
  variant: 'side' | 'overlay' | 'float';
  messages: ChatEntry[];
  status: ChatStatus;
  /** waiting 일 때 입력칸 안내 */
  waitingHint?: string;
  /** 보내기. 보냈으면 null, 못 보냈으면 이유 글 (입력한 글은 그대로 둠) */
  onSend: (text: string) => string | null;
  inputRef: React.RefObject<HTMLInputElement | null>;
  /** 입력칸에 들어가면: 누르고 있던 이동 키를 풂 */
  onInputFocus: () => void;
  /** 닫기 버튼 (휴대폰 창·전체화면 접기). 없으면 버튼도 없음 */
  onClose?: () => void;
  closeLabel?: string;
  className?: string;
  style?: React.CSSProperties;
}

/** 채팅 줄 앞 구역 표시 (잠깐 보기 줄에도 씀) */
export const ChatZoneTag: React.FC<{ zone: NonNullable<ChatEntry['zone']> }> = ({ zone }) => (
  <span className="inline-block align-[1px] mr-1 px-1.5 rounded-pill border border-hairline bg-canvas/70 [text-shadow:none] text-[10px] leading-4 font-medium text-muted" data-chat-zone={zone}>
    {ZONE_LABEL[zone]}
  </span>
);

/** 맨 아래에서 이만큼(px) 안이면 새 줄이 올 때 따라 내려감 */
const STICK_PX = 24;

const TempleChat: React.FC<Props> = ({ variant, messages, status, waitingHint, onSend, inputRef, onInputFocus, onClose, closeLabel, className, style }) => {
  const [draft, setDraft] = useState('');
  const [hint, setHint] = useState<string | null>(null);
  const [unseen, setUnseen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const atBottomRef = useRef(true);
  const lastKey = messages.length > 0 ? messages[messages.length - 1].key : -1;

  // 새 줄: 맨 아래를 보고 있었으면 따라 내려가고, 위로 올려 읽는 중이면 '새 메시지' 표시
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!el || lastKey < 0) return;
    if (atBottomRef.current) el.scrollTop = el.scrollHeight;
    else setUnseen(true);
  }, [lastKey]);

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < STICK_PX;
    atBottomRef.current = atBottom;
    if (atBottom) setUnseen(false);
  };

  const toBottom = () => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    atBottomRef.current = true;
    setUnseen(false);
  };

  const send = () => {
    if (status !== 'ready' || !draft.trim()) return;
    const err = onSend(draft);
    setHint(err);
    if (err === null) {
      setDraft('');
      toBottom();
    }
  };

  const overlay = variant === 'overlay';
  const float = variant === 'float';
  const len = chatLength(draft);
  const look = float
    ? // 밝은 테마는 밝은 장면 위에서 글이 묻혀 바탕을 조금 더 진하게 (TODO 101 E, 098 기본 30% → 45%)
      'bg-canvas/30 light:bg-canvas/45 hover:bg-canvas/70 focus-within:bg-canvas/70 transition-colors duration-150 motion-reduce:transition-none rounded-md temple-chat-float'
    : overlay
      ? 'bg-canvas/90 rounded-md border border-hairline shadow-md'
      : 'bg-canvas';

  return (
    <section aria-label="채팅" data-temple-chat={variant} style={style} className={`flex flex-col min-h-0 text-ink ${look} ${className ?? ''}`}>
      <div className={`flex items-center gap-2 px-3 shrink-0 ${float ? 'h-9' : 'h-11 border-b border-hairline'}`}>
        <h2 className="shrink-0 text-sm font-semibold">채팅</h2>
        {!float && <span className="text-[11px] text-muted truncate">같은 관 사람들과 · 저장되지 않아요</span>}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel ?? '채팅 닫기'}
            title={closeLabel ?? '채팅 닫기'}
            className={`ml-auto -mr-2 inline-flex items-center justify-center rounded-full text-muted hover:text-ink cursor-pointer ${float ? 'w-9 h-9' : 'w-11 h-11'}`}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="relative flex-1 min-h-0">
        <div ref={listRef} onScroll={onScroll} role="log" aria-live="polite" className="h-full overflow-y-auto px-3 py-2 space-y-1 text-sm leading-snug">
          {messages.length === 0 ? (
            <p className="text-xs text-muted py-2">아직 채팅이 없어요. 들어오기 전 대화는 보이지 않아요.</p>
          ) : (
            messages.map((m) => (
              <p key={m.key} className="break-words [overflow-wrap:anywhere]">
                {m.system ? (
                  // 알림 줄 (TODO 109: 108배 마침): 이름 없이 흐리게
                  <span className="text-muted text-xs">{m.text}</span>
                ) : (
                  <>
                    {m.zone && <ChatZoneTag zone={m.zone} />}
                    <span className={`font-semibold mr-1.5 ${m.self ? 'text-(--color-notion-blue)' : 'text-muted'}`}>{m.nick}</span>
                    <span>{m.text}</span>
                  </>
                )}
              </p>
            ))
          )}
        </div>
        {unseen && (
          <button
            type="button"
            onClick={toBottom}
            className="absolute left-1/2 -translate-x-1/2 bottom-2 h-8 px-3 inline-flex items-center gap-1 rounded-pill bg-(--color-notion-blue) text-white text-xs font-medium shadow-sm cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5" />새 메시지
          </button>
        )}
      </div>

      <div className={`shrink-0 px-2 py-2 ${float ? '' : 'border-t border-hairline'}`}>
        {status === 'off' ? (
          <p role="status" className="px-1 py-2.5 text-xs text-muted text-center">
            채팅이 잠시 꺼져 있어요
          </p>
        ) : (
          <>
            <div className="flex items-center gap-1.5">
              <input
                ref={inputRef}
                type="text"
                value={draft}
                maxLength={CHAT_MAX_CHARS * 2}
                disabled={status !== 'ready'}
                enterKeyHint="send"
                autoComplete="off"
                aria-label="채팅 입력"
                placeholder={status === 'ready' ? (overlay ? '메시지 보내기' : '메시지 보내기 (Enter)') : (waitingHint ?? '잠시만 기다려 주세요')}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (hint) setHint(null);
                }}
                onFocus={onInputFocus}
                onKeyDown={(e) => {
                  // 한글 조합 중 Enter 는 글자 확정이라 보내지 않음
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                    e.preventDefault();
                    send();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                // 휴대폰은 16px 이상이어야 입력할 때 화면이 확대되지 않음
                className={`flex-1 min-w-0 h-11 px-4 rounded-pill border border-hairline text-ink placeholder:text-muted focus:outline-none focus:border-ink disabled:opacity-60 ${
                  float ? 'bg-canvas/60 hover:bg-canvas/70 focus:bg-canvas/70 transition-colors duration-150 motion-reduce:transition-none' : 'bg-surface'
                } ${overlay ? 'text-base' : 'text-sm'}`}
              />
              <button
                type="button"
                onClick={send}
                disabled={status !== 'ready' || !draft.trim()}
                aria-label="채팅 보내기"
                className="shrink-0 w-11 h-11 inline-flex items-center justify-center rounded-full bg-(--color-notion-blue) hover:bg-(--color-notion-blue-active) text-white cursor-pointer disabled:opacity-40 disabled:cursor-default"
              >
                <SendHorizontal className="w-4 h-4" />
              </button>
            </div>
            {(hint || len > CHAT_MAX_CHARS - 20) && (
              <p role={hint ? 'alert' : undefined} className={`px-2 pt-1 text-[11px] ${hint || len > CHAT_MAX_CHARS ? 'text-red-600 dark:text-red-400' : 'text-muted'}`}>
                {hint ?? `${len}/${CHAT_MAX_CHARS}자`}
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
};

export default TempleChat;
