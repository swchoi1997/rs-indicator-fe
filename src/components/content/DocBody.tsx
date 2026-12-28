// 설명 글(ContentDoc)의 섹션들을 그림 (TODO 061). 화면 아래 설명 상자(DocPanel)가 씀
import React from 'react';
import type { DocSection } from '../../content/indicatorDocs';

export const DocSections: React.FC<{ sections: DocSection[] }> = ({ sections }) => {
  return (
    <>
      {sections.map((section) => (
        <section key={section.heading} className="space-y-1.5">
          <h3 className="text-sm font-semibold text-ink">{section.heading}</h3>
          {section.paragraphs?.map((p) => (
            <p key={p} className="text-sm leading-relaxed text-ink">
              {p}
            </p>
          ))}
          {section.terms && section.terms.length > 0 && (
            <dl className="space-y-2">
              {section.terms.map((t) => (
                <div key={t.term} className="text-sm leading-relaxed">
                  <dt className="font-semibold text-ink">{t.term}</dt>
                  <dd className="text-ink">{t.desc}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      ))}
    </>
  );
};
