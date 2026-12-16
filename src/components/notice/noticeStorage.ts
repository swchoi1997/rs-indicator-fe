// 공지 팝업을 보여줄지 정하는 규칙 (TODO 056). 판단은 순수 함수, tests/notice-storage.test.ts
// - '다시 보지 않기': 그 공지(번호+버전)는 이 브라우저에서 다시 안 뜸
// - '닫기': 그날은 다시 안 뜨고, 다음 날 처음 들어오면 다시 뜸
// - 한 번 뜬 공지는 같은 탭(방문)에서는 페이지를 옮기거나 새로고침해도 다시 안 뜸 (TODO 092, sessionStorage)
// - 새 공지(번호가 다름)나 '다시 보여주기'로 버전이 오른 공지는 위 기록과 맞지 않아 다시 뜸

export const HIDDEN_FOREVER_KEY = 'notice_hidden_forever';
export const CLOSED_ON_KEY = 'notice_closed_on';
export const SEEN_SESSION_KEY = 'notice_seen_session';

export interface NoticeRef {
  notice_id: number;
  version: number;
}

export interface NoticeMemory {
  hiddenForever: string | null; // "<id>:<version>"
  closedOn: string | null; // "<id>:<version>:<YYYY-MM-DD>"
  seenSession: string | null; // "<id>:<version>", 이 탭에서 이미 보여줌
}

export const noticeKey = (n: NoticeRef) => `${n.notice_id}:${n.version}`;

export function shouldShowNotice(notice: NoticeRef | null, memory: NoticeMemory, today: string): boolean {
  if (!notice) return false;
  const key = noticeKey(notice);
  if (memory.hiddenForever === key) return false;
  if (memory.closedOn === `${key}:${today}`) return false;
  if (memory.seenSession === key) return false;
  return true;
}

// 저장소를 못 쓰면(사생활 보호 모드 등) 기록 없이 동작: 페이지를 열 때마다 한 번 보임
export function readNoticeMemory(): NoticeMemory {
  let hiddenForever: string | null = null;
  let closedOn: string | null = null;
  let seenSession: string | null = null;
  try {
    hiddenForever = localStorage.getItem(HIDDEN_FOREVER_KEY);
    closedOn = localStorage.getItem(CLOSED_ON_KEY);
  } catch (err) {
    console.error('공지 기록을 읽지 못했습니다:', err);
  }
  try {
    seenSession = sessionStorage.getItem(SEEN_SESSION_KEY);
  } catch (err) {
    console.error('공지 방문 기록을 읽지 못했습니다:', err);
  }
  return { hiddenForever, closedOn, seenSession };
}

// 이 탭(방문)에서 공지를 보여줬다고 기록: 같은 방문 중 다시 열려도(새로고침·링크 이동) 안 뜸
export function rememberSeenSession(notice: NoticeRef) {
  try {
    sessionStorage.setItem(SEEN_SESSION_KEY, noticeKey(notice));
  } catch (err) {
    console.error('공지 방문 기록을 저장하지 못했습니다:', err);
  }
}

export function rememberHiddenForever(notice: NoticeRef) {
  try {
    localStorage.setItem(HIDDEN_FOREVER_KEY, noticeKey(notice));
  } catch (err) {
    console.error('공지 기록을 저장하지 못했습니다:', err);
  }
}

export function rememberClosedToday(notice: NoticeRef, today: string) {
  try {
    localStorage.setItem(CLOSED_ON_KEY, `${noticeKey(notice)}:${today}`);
  } catch (err) {
    console.error('공지 기록을 저장하지 못했습니다:', err);
  }
}
