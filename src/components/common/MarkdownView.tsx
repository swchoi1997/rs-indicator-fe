// 마크다운 본문 표시 (TODO 056 공지·관리자 미리보기 공용). HTML 은 그리지 않고 글자로만 보여준다
import React, { useMemo, type ReactNode } from 'react';
import { parseMarkdown, type MdBlock, type MdInline } from './markdown';

const renderInline = (nodes: MdInline[], onLinkClick?: () => void): ReactNode[] =>
  nodes.map((n, i) => {
    switch (n.t) {
      case 'text':
        return <React.Fragment key={i}>{n.v}</React.Fragment>;
      case 'br':
        return <br key={i} />;
      case 'strong':
        return <strong key={i} className="font-semibold">{renderInline(n.c, onLinkClick)}</strong>;
      case 'em':
        return <em key={i}>{renderInline(n.c, onLinkClick)}</em>;
      case 'del':
        return <del key={i} className="text-muted">{renderInline(n.c, onLinkClick)}</del>;
      case 'code':
        return <code key={i} className="px-1 py-0.5 rounded-xs bg-surface-soft font-mono text-[0.9em]">{n.v}</code>;
      case 'link': {
        const external = !n.href.startsWith('/');
        return (
          <a
            key={i}
            href={n.href}
            className="text-(--color-notion-blue) underline underline-offset-2 hover:text-(--color-notion-blue-active) break-words"
            onClick={onLinkClick}
            {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {renderInline(n.c, onLinkClick)}
          </a>
        );
      }
    }
  });

const HEADING_CLASS: Record<number, string> = {
  1: 'text-lg font-semibold tracking-tight',
  2: 'text-base font-semibold tracking-tight',
  3: 'text-[15px] font-semibold',
};

const renderBlocks = (blocks: MdBlock[], onLinkClick?: () => void): ReactNode[] =>
  blocks.map((b, i) => {
    switch (b.t) {
      case 'h': {
        const cls = HEADING_CLASS[b.level] ?? 'text-sm font-semibold';
        // 공지 제목이 이미 h2 라서 본문 제목은 h3 부터
        const Tag = (b.level <= 1 ? 'h3' : b.level === 2 ? 'h4' : 'h5') as 'h3' | 'h4' | 'h5';
        return <Tag key={i} className={cls}>{renderInline(b.c, onLinkClick)}</Tag>;
      }
      case 'p':
        return <p key={i}>{renderInline(b.c, onLinkClick)}</p>;
      case 'ul':
        return (
          <ul key={i} className="list-disc pl-5 space-y-1">
            {b.items.map((it, j) => <li key={j}>{renderInline(it, onLinkClick)}</li>)}
          </ul>
        );
      case 'ol':
        return (
          <ol key={i} start={b.start} className="list-decimal pl-5 space-y-1">
            {b.items.map((it, j) => <li key={j}>{renderInline(it, onLinkClick)}</li>)}
          </ol>
        );
      case 'quote':
        return <blockquote key={i} className="border-l-2 border-hairline pl-3 text-muted space-y-2">{renderBlocks(b.c, onLinkClick)}</blockquote>;
      case 'hr':
        return <hr key={i} className="border-hairline" />;
      case 'code':
        return (
          <pre key={i} className="p-3 rounded-md bg-surface-soft font-mono text-[13px] overflow-x-auto whitespace-pre">
            <code>{b.v}</code>
          </pre>
        );
    }
  });

// onLinkClick: 본문 링크를 누를 때 함께 부를 함수 (TODO 092 공지 팝업은 '닫기'로 처리, 관리자 미리보기는 안 씀)
export const MarkdownView: React.FC<{ source: string; className?: string; onLinkClick?: () => void }> = ({
  source,
  className,
  onLinkClick,
}) => {
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  return (
    <div className={`text-sm leading-relaxed text-ink space-y-3 break-words ${className ?? ''}`}>
      {renderBlocks(blocks, onLinkClick)}
    </div>
  );
};
