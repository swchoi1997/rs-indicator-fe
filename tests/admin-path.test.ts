/**
 * 관리자 주소 숨기기 (014): 비밀 주소는 해시로만 비교, 예전 /admin 은 첫 화면으로
 */

import { describe, it, expect } from './harness.ts';
import { adminPathSegment, isAdminPath, isLegacyAdminPath, sha256Hex } from '../src/utils/adminPath.ts';

const SECRET = '/x-test-admin';

describe('관리자 주소: 첫 경로 조각', () => {
  it('끝의 / 와 하위 경로는 같은 조각', () => {
    expect(adminPathSegment('/x-test-admin')).toBe('/x-test-admin');
    expect(adminPathSegment('/x-test-admin/')).toBe('/x-test-admin');
    expect(adminPathSegment('/x-test-admin/sub/page')).toBe('/x-test-admin');
  });
  it('루트와 빈 값은 null', () => {
    expect(adminPathSegment('/')).toBeNull();
    expect(adminPathSegment('')).toBeNull();
  });
});

describe('관리자 주소: 해시 비교', () => {
  it('sha256Hex 는 표준 값과 같음', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
  it('해시가 맞으면 관리자 화면 (하위 경로·끝 / 포함)', async () => {
    const hash = await sha256Hex(SECRET);
    expect(await isAdminPath('/x-test-admin', hash)).toBe(true);
    expect(await isAdminPath('/x-test-admin/', hash)).toBe(true);
    expect(await isAdminPath('/x-test-admin/anything', hash)).toBe(true);
  });
  it('다른 주소·대소문자 다름·루트는 아님', async () => {
    const hash = await sha256Hex(SECRET);
    expect(await isAdminPath('/X-TEST-ADMIN', hash)).toBe(false);
    expect(await isAdminPath('/x-test-admin2', hash)).toBe(false);
    expect(await isAdminPath('/admin', hash)).toBe(false);
    expect(await isAdminPath('/', hash)).toBe(false);
  });
  it('해시가 비어 있으면(주소 설정 없음) 어디서도 열리지 않음', async () => {
    expect(await isAdminPath('/admin', '')).toBe(false);
    expect(await isAdminPath('/x-test-admin', '')).toBe(false);
  });
});

describe('예전 /admin 주소는 첫 화면으로', () => {
  it('/admin, /admin/, /admin/x 는 예전 주소', () => {
    expect(isLegacyAdminPath('/admin')).toBe(true);
    expect(isLegacyAdminPath('/admin/')).toBe(true);
    expect(isLegacyAdminPath('/admin/x')).toBe(true);
  });
  it('/administer, /, 비밀 주소는 아님', () => {
    expect(isLegacyAdminPath('/administer')).toBe(false);
    expect(isLegacyAdminPath('/')).toBe(false);
    expect(isLegacyAdminPath('/x-test-admin')).toBe(false);
  });
});
