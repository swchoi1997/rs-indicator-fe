// 전체 공지 팝업 (TODO 056): PC는 가운데 창, 모바일은 아래에서 올라오는 창
// 버튼: '다시 보지 않기'(이 공지는 다시 안 뜸), '닫기'(오늘만 숨김). Esc·바깥 누르기 = 닫기
// 본문 링크 누르기 = 닫기 (TODO 092): onLinkClick 으로 받음
import React from 'react';
import { Megaphone } from 'lucide-react';
import type { ActiveNotice } from '../../api/types';
import { MarkdownView } from '../common/MarkdownView';
import { POPUP_BTN_PRIMARY, POPUP_BTN_SECONDARY, PopupShell } from '../common/PopupShell';

export const NoticePopup: React.FC<{
  notice: ActiveNotice;
  onClose: () => void;
  onHideForever: () => void;
  onLinkClick: () => void;
}> = ({ notice, onClose, onHideForever, onLinkClick }) => (
  <PopupShell
    title={notice.title}
    icon={<Megaphone className="w-5 h-5 mt-0.5 shrink-0 text-(--color-notion-blue)" aria-hidden="true" />}
    onClose={onClose}
    footer={
      <>
        <button type="button" onClick={onHideForever} className={POPUP_BTN_SECONDARY}>
          다시 보지 않기
        </button>
        <button type="button" onClick={onClose} className={POPUP_BTN_PRIMARY}>
          닫기
        </button>
      </>
    }
  >
    <MarkdownView source={notice.body_md} onLinkClick={onLinkClick} />
  </PopupShell>
);
