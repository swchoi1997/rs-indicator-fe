// 관리자 주소 판별: 비밀 주소는 공개 번들에 넣지 않고 SHA-256 값만 넣어 비교한다 (vite.config.ts 의 __ADMIN_PATH_HASH__)
// 예전 /admin 주소는 첫 화면으로 보낸다

/** 주소의 첫 경로 조각 ('/a/b/' → '/a'), 루트면 null */
export const adminPathSegment = (pathname: string): string | null => {
  const first = pathname.split('/').find((part) => part.length > 0);
  return first ? `/${first}` : null;
};

/** 문자열의 SHA-256 (소문자 hex). 브라우저는 https·localhost 에서만 crypto.subtle 이 있음 */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** 지금 주소가 관리자 화면인지. 해시가 비어 있으면(주소 설정 없음) 항상 아님 */
export async function isAdminPath(pathname: string, expectedHash: string): Promise<boolean> {
  const segment = adminPathSegment(pathname);
  if (!expectedHash || !segment) return false;
  return (await sha256Hex(segment)) === expectedHash;
}

/** 예전 관리자 주소 (/admin, /admin/…) */
export const isLegacyAdminPath = (pathname: string): boolean => adminPathSegment(pathname) === '/admin';
