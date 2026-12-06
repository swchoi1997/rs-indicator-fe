// 오늘의 투표 브라우저 열쇠 (TODO 055). 로그인 대신 이 브라우저만 아는 무작위 값으로 닉네임을 찾는다.
// 서버는 이 값의 해시만 저장한다. 저장소를 못 쓰면(사생활 보호 모드 등) 그 페이지를 여는 동안만 메모리에 둔다.

export const PLAYER_KEY_STORAGE = 'fun_player_key';
let memoryKey: string | null = null;

const isValidKey = (v: string | null): v is string => !!v && /^[0-9a-f]{64}$/.test(v);

/** 32바이트 무작위 값을 16진수 64자로 */
export function generatePlayerKey(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** 저장된 열쇠 (닉네임을 정한 적이 없으면 null) */
export function readPlayerKey(): string | null {
  try {
    const v = localStorage.getItem(PLAYER_KEY_STORAGE);
    if (isValidKey(v)) return v;
  } catch (err) {
    console.error('투표 열쇠를 읽지 못했습니다:', err);
  }
  return memoryKey;
}

export function savePlayerKey(key: string) {
  memoryKey = key;
  try {
    localStorage.setItem(PLAYER_KEY_STORAGE, key);
  } catch (err) {
    console.error('투표 열쇠를 저장하지 못했습니다 (이 페이지를 닫으면 닉네임을 다시 찾을 수 없어요):', err);
  }
}
