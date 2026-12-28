// 개인정보 처리방침 (TODO 035): /privacy 주소에서 main.tsx 가 그림
// 내용은 실제 동작 기준: 방문 통계(utils/analytics.ts → /analytics/ping), 브라우저 저장소, 로그인 쿠키(TODO 133), 광고 쿠키(TODO 134), TradingView 위젯
// 문의처는 코드에 넣지 않고 VITE_CONTACT_EMAIL 로 받음 (없으면 문의처 줄을 숨김)
import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { adConfig } from './ads/adConfig';

// 광고 설명은 지금 쓰는 광고사에 맞춤 (TODO 112, 134)
const AD_PROVIDER = adConfig(import.meta.env).provider;
const EFFECTIVE_DATE = '2026년 12월 29일';
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const contactEmail = (import.meta.env.VITE_CONTACT_EMAIL ?? '').trim();
const CONTACT = EMAIL_RE.test(contactEmail) ? contactEmail : null;

const linkClass = 'text-notion-blue underline underline-offset-2 break-all';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-2">
    <h2 className="text-base sm:text-lg font-semibold text-ink">{title}</h2>
    <div className="space-y-2 text-sm leading-relaxed text-ink">{children}</div>
  </section>
);

const ExtLink: React.FC<{ href: string; children: React.ReactNode }> = ({ href, children }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
    {children}
  </a>
);

export const PrivacyPolicy: React.FC = () => (
  <div className="min-h-screen bg-canvas text-ink font-sans">
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">
      <a href="/" className="inline-flex items-center gap-1 min-h-11 text-sm text-muted hover:text-ink transition-colors">
        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        주식 기도원으로 돌아가기
      </a>

      <header className="space-y-1.5">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">개인정보 처리방침</h1>
        <p className="text-xs text-muted">Indicator Tracker · 시행일 {EFFECTIVE_DATE}</p>
      </header>

      <p className="text-sm leading-relaxed">
        Indicator Tracker(이하 '사이트')는 회원 가입이 없고, 이름·연락처처럼 개인을 직접 알아볼 수 있는 정보를 받지 않습니다. 사이트를 이용할 때
        아래 정보가 자동으로 처리됩니다.
      </p>

      <Section title="1. 자동으로 모으는 정보와 이용 목적">
        <ul className="list-disc pl-5 space-y-1">
          <li>방문자 구분 값: 브라우저에 저장되는 무작위 값으로, 누구인지는 알 수 없습니다.</li>
          <li>기기 종류(PC·모바일), 본 화면의 주소, 브라우저 정보(User-Agent), 방문 날짜</li>
        </ul>
        <p>이 정보는 일·주·월 방문자 수를 세고 사이트를 고치는 데에만 씁니다. 다른 곳에 팔거나 넘기지 않습니다.</p>
        <p>사이트를 운영하는 서버와 호스팅 서비스는 보안과 장애 대응을 위해 IP 주소 같은 접속 기록을 자동으로 남길 수 있습니다.</p>
      </Section>

      <Section title="2. 브라우저 저장소">
        <p>
          화면 설정(밝은·어두운 화면, 차트 보조지표, 기도원 닉네임·셔츠 등)과 방문자 구분 값은 이용자 기기의 브라우저 저장소(localStorage)에
          저장됩니다. 브라우저 설정에서 사이트 데이터를 지우면 함께 지워집니다.
        </p>
      </Section>

      <Section title="3. 로그인 쿠키">
        <p>
          지표 화면은 비밀번호로 로그인해야 볼 수 있습니다. 로그인하면 로그인 상태를 유지하는 쿠키 1개가 브라우저에 30일 동안 저장됩니다. 이 쿠키는
          로그인 확인에만 쓰고, 로그인하지 않으면 만들어지지 않습니다. 주식 기도원은 로그인 없이 이용할 수 있습니다.
        </p>
      </Section>

      {AD_PROVIDER === 'adfit' ? (
        <Section title="4. 광고와 쿠키 (카카오 애드핏)">
          <p>
            주식 기도원 화면에는 카카오 애드핏(Kakao AdFit) 광고가 나옵니다. 광고를 보여 주는 과정에서 카카오와 광고 사업자가 쿠키나 브라우저 저장소 같은 기술로
            방문·광고 이용 기록을 수집해 광고에 쓸 수 있습니다.
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              카카오가 정보를 다루는 방법: <ExtLink href="https://www.kakao.com/policy/privacy">카카오 개인정보 처리방침</ExtLink>
            </li>
            <li>쿠키 저장은 브라우저 설정에서 막거나 지울 수 있습니다.</li>
          </ul>
        </Section>
      ) : (
        <Section title="4. 광고와 쿠키 (Google AdSense)">
          <p>
            주식 기도원 화면에는 Google AdSense 광고가 나옵니다. Google을 포함한 제3자 광고 사업자는 쿠키를 사용해, 이용자가 이 사이트나 다른 사이트를
            방문한 기록을 바탕으로 광고를 보여 줄 수 있습니다.
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>
              Google이 광고에 정보를 쓰는 방법:{' '}
              <ExtLink href="https://policies.google.com/technologies/ads">policies.google.com/technologies/ads</ExtLink>
            </li>
            <li>
              맞춤 광고 끄기: <ExtLink href="https://adssettings.google.com">Google 광고 설정</ExtLink>
            </li>
            <li>
              다른 광고 사업자의 맞춤 광고 끄기: <ExtLink href="https://www.aboutads.info/choices">www.aboutads.info/choices</ExtLink>
            </li>
          </ul>
        </Section>
      )}

      <Section title="5. 외부 차트 서비스">
        <p>
          미국 종목 차트는 TradingView 위젯으로 보여 줍니다. 이 차트 안에서는 TradingView의 개인정보 처리방침이 적용되며, TradingView가 쿠키를 쓸 수
          있습니다.
        </p>
      </Section>

      {CONTACT && (
        <Section title="6. 문의">
          <p>
            개인정보와 관련한 문의나 삭제 요청은 아래 주소로 보내 주세요.
            <br />
            <a href={`mailto:${CONTACT}`} className={linkClass}>
              {CONTACT}
            </a>
          </p>
        </Section>
      )}

      <Section title={`${CONTACT ? 7 : 6}. 방침 변경`}>
        <p>내용이 바뀌면 이 페이지에 시행일과 함께 알립니다.</p>
      </Section>
    </div>
  </div>
);
