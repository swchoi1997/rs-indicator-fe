/**
 * 광고 설정 (TODO 035, 112): 환경변수 → 광고사·모드·광고 단위, ads.txt, 사이트 확인 태그
 */
import { describe, it, expect } from './harness.ts';
import { adClient, adConfig, adfitBanner, adsTxt, adsenseMetaTag, adsenseScriptSrc, showsAd, showsSideAd } from '../src/components/ads/adConfig.ts';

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

describe('카카오 애드핏 (112)', () => {
  const PC = 'DAN-AbCdEfGh12345678';
  const MOBILE = 'DAN-ZyXwVuTs87654321';
  const ADFIT = { VITE_AD_PROVIDER: 'adfit', VITE_ADFIT_UNIT_PC: PC, VITE_ADFIT_UNIT_MOBILE: MOBILE };

  it('VITE_AD_PROVIDER 가 없거나 모르는 값이면 지금처럼 adsense', () => {
    expect(adConfig({}).provider).toBe('adsense');
    expect(adConfig({ ...ADFIT, VITE_AD_PROVIDER: 'other' }).provider).toBe('adsense');
    expect(adConfig({ ...ADFIT, VITE_AD_PROVIDER: 'other' }).mode).toBe('off');
  });
  it('adfit 이면 두 자리 모두 광고', () => {
    const c = adConfig({ ...ADFIT, VITE_AD_PROVIDER: ' AdFit ' });
    expect(c.provider).toBe('adfit');
    expect(c.mode).toBe('live');
    expect(showsAd(c, 'home')).toBe(true);
    expect(showsAd(c, 'view')).toBe(true);
  });
  it('adfit 이면 AdSense 광고는 안 나오지만 심사용 meta 태그·ads.txt 는 유지', () => {
    const env = { ...ADFIT, VITE_ADSENSE_CLIENT: CLIENT, VITE_ADSENSE_SLOT_VIEW: '1234567890' };
    expect(adConfig(env).client).toBe(null);
    expect(adsTxt(env) !== null).toBe(true);
    expect(adsenseMetaTag(env) !== null).toBe(true);
  });
  it('광고단위 형식이 틀리거나 없으면 off', () => {
    expect(adConfig({ VITE_AD_PROVIDER: 'adfit' }).mode).toBe('off');
    expect(adConfig({ VITE_AD_PROVIDER: 'adfit', VITE_ADFIT_UNIT_PC: '"><script>', VITE_ADFIT_UNIT_MOBILE: '123' }).mode).toBe('off');
  });
  it('자리 폭에 들어가는 배너 하나만 고름 (잘리지 않게)', () => {
    const { adfit } = adConfig(ADFIT);
    expect(adfitBanner(adfit, 1400)).toEqual({ unit: PC, width: 728, height: 90 });
    expect(adfitBanner(adfit, 728)).toEqual({ unit: PC, width: 728, height: 90 });
    expect(adfitBanner(adfit, 727)).toEqual({ unit: MOBILE, width: 320, height: 100 });
    expect(adfitBanner(adfit, 320)).toEqual({ unit: MOBILE, width: 320, height: 100 });
    expect(adfitBanner(adfit, 319)).toBe(null);
  });
  it('오른쪽 세로 광고: adfit 이고 화면이 넓고 세로 광고단위가 있을 때만', () => {
    const side = { ...ADFIT, VITE_ADFIT_UNIT_SIDE: 'DAN-SideSide12345678' };
    expect(showsSideAd(adConfig(side), 1440)).toBe(true);
    expect(showsSideAd(adConfig(side), 1439)).toBe(false);
    expect(showsSideAd(adConfig(ADFIT), 1920)).toBe(false);
    expect(showsSideAd(adConfig({ ...side, VITE_AD_PROVIDER: 'adsense', VITE_ADSENSE_CLIENT: CLIENT }), 1920)).toBe(false);
    expect(showsSideAd(adConfig({ VITE_AD_PROVIDER: 'adfit', VITE_ADS_PREVIEW: '1' }), 1920)).toBe(true);
  });
  it('PC 광고단위만 없으면 넓은 자리에도 모바일 배너', () => {
    const { adfit } = adConfig({ VITE_AD_PROVIDER: 'adfit', VITE_ADFIT_UNIT_MOBILE: MOBILE });
    expect(adfitBanner(adfit, 1400)).toEqual({ unit: MOBILE, width: 320, height: 100 });
  });
});
