// 관리자 '공지' 화면 (TODO 056): 공지 목록 + 쓰기·고치기(마크다운 + 미리보기)
// 켜져 있고 기간 안인 공지 중 가장 최근 1건이 방문자에게 팝업으로 보인다
import React, { useCallback, useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { adminCreateNotice, adminDeleteNotice, adminListNotices, adminUpdateNotice } from '../../api/client';
import type { AdminNotice, AdminNoticeInput } from '../../api/types';
import { LoadingSpinner } from '../common/LoadingSpinner';
import { EmptyState } from '../common/EmptyState';
import { MarkdownView } from '../common/MarkdownView';
import { FeedbackLine, SectionCard, Toggle, useAdminAction, useAdminList } from './adminUi';
import { BTN_DANGER, BTN_PRIMARY, BTN_SECONDARY, INPUT, LABEL } from './adminStyles';
import { ConfirmButton } from './collection/Sheet';

const TITLE_MAX = 100;
const BODY_MAX = 10_000;

const SAMPLE_BODY = `## 안내
새 기능이 생겼어요.

- **굵게**, *기울임*, [링크](https://example.com)
- 목록은 - 로 시작`;

interface Draft {
  noticeId: number | null; // null = 새 공지
  title: string;
  body: string;
  isActive: boolean;
  startsAt: string; // datetime-local 값 'YYYY-MM-DDTHH:MM' 또는 ''
  endsAt: string;
  reshow: boolean;
}

const EMPTY_DRAFT: Draft = { noticeId: null, title: '', body: '', isActive: true, startsAt: '', endsAt: '', reshow: false };

// 서버 'YYYY-MM-DD HH:MM:SS' → datetime-local 'YYYY-MM-DDTHH:MM'
const toLocalInput = (v: string | null) => (v ? v.slice(0, 16).replace(' ', 'T') : '');
const showDateTime = (v: string | null) => (v ? v.slice(0, 16) : '');

const draftOf = (n: AdminNotice): Draft => ({
  noticeId: n.notice_id,
  title: n.title,
  body: n.body_md,
  isActive: n.is_active,
  startsAt: toLocalInput(n.starts_at),
  endsAt: toLocalInput(n.ends_at),
  reshow: false,
});

const inputOf = (d: Draft): AdminNoticeInput => ({
  title: d.title,
  body_md: d.body,
  is_active: d.isActive,
  starts_at: d.startsAt || null,
  ends_at: d.endsAt || null,
  reshow: d.reshow,
});

const periodText = (n: AdminNotice) => {
  if (!n.starts_at && !n.ends_at) return '기간 제한 없음';
  return `${showDateTime(n.starts_at) || '바로'} ~ ${showDateTime(n.ends_at) || '끝 없음'}`;
};

export const NoticeAdmin: React.FC<{ onUnauthorized: () => void }> = ({ onUnauthorized }) => {
  const fetcher = useCallback(() => adminListNotices(), []);
  const { data, error, loading, reload } = useAdminList(fetcher, onUnauthorized, '공지 목록을 불러오지 못했습니다.');
  const { feedback, busyKey, run } = useAdminAction(onUnauthorized);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [tab, setTab] = useState<'write' | 'preview'>('write');

  // 지금 방문자에게 보이는 공지 (켜짐 + 기간 안 중 가장 최근)
  const now = new Date();
  const pad = (x: number) => String(x).padStart(2, '0');
  const nowText = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const liveId =
    data?.find((n) => n.is_active && (!n.starts_at || n.starts_at <= nowText) && (!n.ends_at || n.ends_at > nowText))?.notice_id ?? null;

  const save = async () => {
    if (!draft) return;
    const input = inputOf(draft);
    const res =
      draft.noticeId === null
        ? await run('save', () => adminCreateNotice(input), '공지를 올렸습니다.', '공지를 저장하지 못했습니다.')
        : await run('save', () => adminUpdateNotice(draft.noticeId as number, input), draft.reshow ? '고쳤고, 모두에게 다시 보여줍니다.' : '고쳤습니다.', '공지를 저장하지 못했습니다.');
    if (res.ok) {
      setDraft(null);
      reload();
    }
  };

  const remove = async (n: AdminNotice) => {
    const res = await run(`del:${n.notice_id}`, () => adminDeleteNotice(n.notice_id), '공지를 지웠습니다.', '공지를 지우지 못했습니다.');
    if (res.ok) {
      if (draft?.noticeId === n.notice_id) setDraft(null);
      reload();
    }
  };

  const toggleActive = async (n: AdminNotice, next: boolean) => {
    const res = await run(
      `act:${n.notice_id}`,
      () => adminUpdateNotice(n.notice_id, { ...inputOf(draftOf(n)), is_active: next }),
      next ? '공지를 켰습니다.' : '공지를 껐습니다.',
      '공지를 바꾸지 못했습니다.'
    );
    if (res.ok) reload();
  };

  const canSave = !!draft && draft.title.trim().length > 0 && draft.body.trim().length > 0 && busyKey === null;

  return (
    <div className="space-y-4">
      {draft && (
        <SectionCard
          title={draft.noticeId === null ? '새 공지' : `공지 고치기 #${draft.noticeId}`}
          description="방문자가 그날 처음 들어오면 팝업으로 보입니다. 켜져 있고 기간 안인 공지 중 가장 최근 것 하나만 보입니다."
        >
          <div className="p-4 space-y-4">
            <label className="block space-y-1">
              <span className={LABEL}>제목</span>
              <input
                className={INPUT}
                value={draft.title}
                maxLength={TITLE_MAX}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="예: 서비스 점검 안내"
              />
            </label>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className={LABEL}>본문 (마크다운)</span>
                {/* 모바일은 쓰기·미리보기를 번갈아, PC는 나란히 */}
                <div className="lg:hidden inline-flex rounded-pill border border-hairline p-0.5" role="tablist">
                  {(['write', 'preview'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      aria-selected={tab === k}
                      onClick={() => setTab(k)}
                      className={`h-9 px-3 rounded-pill text-xs cursor-pointer ${tab === k ? 'bg-ink text-canvas' : 'text-muted'}`}
                    >
                      {k === 'write' ? '쓰기' : '미리보기'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid lg:grid-cols-2 gap-3">
                <div className={tab === 'write' ? '' : 'hidden lg:block'}>
                  <textarea
                    className={`${INPUT} h-72 py-2 font-mono text-sm leading-relaxed resize-y`}
                    value={draft.body}
                    maxLength={BODY_MAX}
                    onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                    placeholder={SAMPLE_BODY}
                  />
                  <p className="text-[11px] text-subtle mt-1">
                    {draft.body.length.toLocaleString()} / {BODY_MAX.toLocaleString()}자 · 제목(#), 목록(-), 굵게(**), 링크([글](주소)) 지원. HTML은 글자로만 보입니다.
                  </p>
                </div>
                <div className={`${tab === 'preview' ? '' : 'hidden lg:block'} h-72 overflow-y-auto rounded-input border border-hairline bg-canvas p-3`}>
                  {draft.body.trim() ? <MarkdownView source={draft.body} /> : <p className="text-sm text-subtle">본문을 쓰면 여기에 미리 보입니다.</p>}
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className={LABEL}>보여주기 시작 (비우면 바로)</span>
                <input type="datetime-local" className={INPUT} value={draft.startsAt} onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })} />
              </label>
              <label className="block space-y-1">
                <span className={LABEL}>보여주기 끝 (비우면 끝 없음)</span>
                <input type="datetime-local" className={INPUT} value={draft.endsAt} onChange={(e) => setDraft({ ...draft, endsAt: e.target.value })} />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div className="flex items-center">
                <Toggle checked={draft.isActive} onChange={(v) => setDraft({ ...draft, isActive: v })} label="공지 켜기" />
                <span className="text-sm">켜기</span>
              </div>
              {draft.noticeId !== null && (
                <label className="flex items-center gap-2 min-h-10 text-sm cursor-pointer">
                  <input type="checkbox" className="w-4 h-4" checked={draft.reshow} onChange={(e) => setDraft({ ...draft, reshow: e.target.checked })} />
                  다시 보여주기 <span className="text-[11px] text-muted">('다시 보지 않기'를 누른 사람에게도 다시 뜸. 오타만 고칠 땐 끄세요)</span>
                </label>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" className={BTN_PRIMARY} disabled={!canSave} onClick={save}>
                {busyKey === 'save' ? '저장 중...' : draft.noticeId === null ? '공지 올리기' : '저장'}
              </button>
              <button type="button" className={BTN_SECONDARY} onClick={() => setDraft(null)}>
                취소
              </button>
            </div>
          </div>
        </SectionCard>
      )}

      <SectionCard
        title="공지"
        description="모든 방문자에게 보이는 공지입니다. 새 공지를 올리면 '다시 보지 않기'를 누른 사람에게도 다시 뜹니다."
        actions={
          <>
            <button type="button" className={BTN_SECONDARY} onClick={reload} aria-label="다시 불러오기">
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              className={BTN_PRIMARY}
              onClick={() => {
                setDraft({ ...EMPTY_DRAFT });
                setTab('write');
              }}
            >
              <Plus className="w-4 h-4" /> 새 공지
            </button>
          </>
        }
      >
        <div className="px-4 pt-3">
          <FeedbackLine feedback={feedback} />
        </div>
        {loading ? (
          <LoadingSpinner message="공지 목록을 불러오는 중입니다..." />
        ) : error ? (
          <p role="alert" className="px-4 py-6 text-sm text-red-600 dark:text-red-400">{error}</p>
        ) : !data || data.length === 0 ? (
          <EmptyState title="공지가 없습니다." description="'새 공지'로 첫 공지를 올려 보세요." className="py-10" />
        ) : (
          <ul className="divide-y divide-hairline">
            {data.map((n) => (
              <li key={n.notice_id} className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-0 flex-1 basis-60">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium break-words">{n.title}</span>
                    {n.notice_id === liveId && (
                      <span className="inline-flex items-center h-5 px-2 rounded-pill border border-emerald-600/40 text-emerald-700 dark:text-emerald-400 text-[11px]">지금 보이는 중</span>
                    )}
                    {n.version > 1 && <span className="text-[11px] text-subtle">버전 {n.version}</span>}
                  </div>
                  <div className="text-[11px] text-muted mt-0.5">
                    #{n.notice_id} · {periodText(n)} · 고친 시각 {showDateTime(n.updated_at)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Toggle checked={n.is_active} disabled={busyKey !== null} onChange={(v) => toggleActive(n, v)} label={n.is_active ? '공지 끄기' : '공지 켜기'} />
                  <button
                    type="button"
                    className={BTN_SECONDARY}
                    onClick={() => {
                      setDraft(draftOf(n));
                      setTab('write');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    <Pencil className="w-4 h-4" /> 고치기
                  </button>
                  <ConfirmButton
                    label={<><Trash2 className="w-4 h-4" /> 지우기</>}
                    question={`'${n.title}' 공지를 지울까요?`}
                    confirmLabel="지우기"
                    className={BTN_DANGER}
                    confirmClassName={BTN_DANGER}
                    disabled={busyKey !== null}
                    onConfirm={() => remove(n)}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
};

