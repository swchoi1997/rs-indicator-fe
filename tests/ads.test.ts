/**
 * 광고 설정 (TODO 035): 환경변수 → 모드·광고 단위, ads.txt, 사이트 확인 태그
 */
import { describe, it, expect } from './harness.ts';
import { adClient, adConfig, adsTxt, adsenseMetaTag, adsenseScriptSrc, showsAd } from '../src/components/ads/adConfig.ts';

const CLIENT = 'ca-pub-1234567890123456';

describe('광고 모드 (035)', () => {
  it('값이 없으면 off: 어디에도 광고 없음', () => {
    const c = adConfig({});
    expect(c.mode).toBe('off');
    expect(showsAd(c, 'view')).toBe(false);
    expect(showsAd(c, 'home')).toBe(false);
  });
  it('게시자 ID만 있으면 live 지만 광고 단위가 없어 칸 없음 (승인 대기 중)', () => {
    const c = adConfig({ VITE_ADSENSE_CLIENT: CLIENT });
    expect(c.mode).toBe('live');
    expect(c.client).toBe(CLIENT);
    expect(showsAd(c, 'view')).toBe(false);
  });
  it('광고 단위가 있는 자리만 광고', () => {
    const c = adConfig({ VITE_ADSENSE_CLIENT: ` ${CLIENT} `, VITE_ADSENSE_SLOT_VIEW: '1234567890' });
    expect(showsAd(c, 'view')).toBe(true);
    expect(showsAd(c, 'home')).toBe(false);
    expect(c.slots.view).toBe('1234567890');
  });
  it('게시자 ID 형식이 틀리면 off', () => {
    for (const bad of ['pub-1234567890123456', 'ca-pub-123', 'ca-pub-12345678901234567', 'ca-pub-x234567890123456']) {
      expect(adConfig({ VITE_ADSENSE_CLIENT: bad, VITE_ADSENSE_SLOT_VIEW: '1234567890' }).mode).toBe('off');
    }
  });
  it('광고 단위 형식이 틀리면 그 자리는 없음', () => {
    const c = adConfig({ VITE_ADSENSE_CLIENT: CLIENT, VITE_ADSENSE_SLOT_VIEW: 'abc', VITE_ADSENSE_SLOT_HOME: '"><script>' });
    expect(showsAd(c, 'view')).toBe(false);
    expect(showsAd(c, 'home')).toBe(false);
  });
  it('VITE_ADS_PREVIEW=1 이면 preview: 모든 자리에 자리 표시, 실제 광고 요청 없음', () => {
    const c = adConfig({ VITE_ADS_PREVIEW: '1', VITE_ADSENSE_CLIENT: CLIENT });
    expect(c.mode).toBe('preview');
    expect(c.client).toBe(null);
    expect(showsAd(c, 'view')).toBe(true);
    expect(showsAd(c, 'home')).toBe(true);
    expect(adConfig({ VITE_ADS_PREVIEW: '0' }).mode).toBe('off');
  });
});

describe('AdSense 신청 준비물 (035)', () => {
  it('ads.txt 한 줄 (ca- 를 뗀 pub- ID)', () => {
    expect(adsTxt({ VITE_ADSENSE_CLIENT: CLIENT })).toBe('google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n');
    expect(adsTxt({})).toBe(null);
  });
  it('사이트 확인 meta 태그', () => {
    expect(adsenseMetaTag({ VITE_ADSENSE_CLIENT: CLIENT })).toBe('<meta name="google-adsense-account" content="ca-pub-1234567890123456" />');
    expect(adsenseMetaTag({ VITE_ADSENSE_CLIENT: 'bad' })).toBe(null);
  });
  it('스크립트 주소', () => {
    expect(adClient({ VITE_ADSENSE_CLIENT: CLIENT })).toBe(CLIENT);
    expect(adsenseScriptSrc(CLIENT)).toBe('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456');
  });
});
