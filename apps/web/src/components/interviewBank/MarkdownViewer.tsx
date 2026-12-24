import { Fragment, useState, type ReactNode } from 'react';

interface MarkdownViewerProps {
  markdown: string;
}

type MarkdownBlock =
  | { kind: 'heading'; level: 2 | 3 | 4; text: string }
  | { kind: 'code'; lang: string; code: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'blockquote'; lines: string[] }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'hr' }
  | { kind: 'paragraph'; text: string };

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[[^\]\n]+\]\([^)\s]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = pattern.exec(text);
  let tokenIndex = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const tokenKey = `${keyPrefix}-${tokenIndex}`;
    tokenIndex += 1;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(<code key={tokenKey}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={tokenKey}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={tokenKey}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch?.[1] && linkMatch[2] && isSafeHttpUrl(linkMatch[2])) {
        nodes.push(
          <a key={tokenKey} href={linkMatch[2]} target="_blank" rel="noreferrer">
            {linkMatch[1]}
          </a>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const cells = parseTableCells(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function parseMarkdownBlocks(raw: string): MarkdownBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? '';
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      index += 1;
      continue;
    }

    const fenceMatch = trimmed.match(/^```([a-zA-Z0-9_+#.-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] ?? '';
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length) {
        const current = lines[index] ?? '';
        if (/^```\s*$/.test(current.trim())) {
          index += 1;
          break;
        }
        codeLines.push(current);
        index += 1;
      }
      blocks.push({ kind: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ kind: 'hr' });
      index += 1;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch?.[1] && headingMatch[2]) {
      const rawDepth = headingMatch[1].length;
      const level: 2 | 3 | 4 = rawDepth <= 2 ? 2 : rawDepth === 3 ? 3 : 4;
      blocks.push({ kind: 'heading', level, text: headingMatch[2].trim() });
      index += 1;
      continue;
    }

    if (
      trimmed.includes('|') &&
      index + 1 < lines.length &&
      isTableSeparatorLine(lines[index + 1] ?? '')
    ) {
      const headers = parseTableCells(trimmed);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length) {
        const rowLine = (lines[index] ?? '').trim();
        if (!rowLine.includes('|') || rowLine.length === 0) {
          break;
        }
        rows.push(parseTableCells(rowLine));
        index += 1;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (index < lines.length) {
        const current = (lines[index] ?? '').trim();
        if (!current.startsWith('>')) {
          break;
        }
        quoteLines.push(current.replace(/^>\s?/, ''));
        index += 1;
      }
      blocks.push({ kind: 'blockquote', lines: quoteLines });
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length) {
        const current = (lines[index] ?? '').trim();
        const itemMatch = current.match(/^[-*+]\s+(.+)$/);
        if (!itemMatch?.[1]) {
          break;
        }
        items.push(itemMatch[1]);
        index += 1;
      }
      blocks.push({ kind: 'ul', items });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (index < lines.length) {
        const current = (lines[index] ?? '').trim();
        const itemMatch = current.match(/^\d+\.\s+(.+)$/);
        if (!itemMatch?.[1]) {
          break;
        }
        items.push(itemMatch[1]);
        index += 1;
      }
      blocks.push({ kind: 'ol', items });
      continue;
    }

    const paragraphLines: string[] = [trimmed];
    index += 1;
    while (index < lines.length) {
      const next = (lines[index] ?? '').trim();
      if (
        next.length === 0 ||
        /^```/.test(next) ||
        /^#{1,4}\s+/.test(next) ||
        /^[-*+]\s+/.test(next) ||
        /^\d+\.\s+/.test(next) ||
        next.startsWith('>') ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(next)
      ) {
        break;
      }
      paragraphLines.push(next);
      index += 1;
    }
    blocks.push({ kind: 'paragraph', text: paragraphLines.join(' ') });
  }

  return blocks;
}

function CodeBlockCard({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="ib-code-block">
      <div className="ib-code-head">
        <span className="ib-code-lang">{lang || 'code'}</span>
        <button type="button" className="ib-code-copy" onClick={() => void handleCopy()}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="ib-code-pre">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownViewer({ markdown }: MarkdownViewerProps) {
  const blocks = parseMarkdownBlocks(markdown);

  return (
    <div className="ib-markdown">
      {blocks.map((block, blockIndex) => {
        const key = `block-${blockIndex}`;
        if (block.kind === 'heading') {
          if (block.level === 2) {
            return <h2 key={key}>{renderInline(block.text, key)}</h2>;
          }
          if (block.level === 3) {
            return <h3 key={key}>{renderInline(block.text, key)}</h3>;
          }
          return <h4 key={key}>{renderInline(block.text, key)}</h4>;
        }
        if (block.kind === 'code') {
          return <CodeBlockCard key={key} lang={block.lang} code={block.code} />;
        }
        if (block.kind === 'hr') {
          return <hr key={key} className="ib-md-hr" />;
        }
        if (block.kind === 'blockquote') {
          return (
            <blockquote key={key} className="ib-md-quote">
              {block.lines.map((line, idx) => (
                <Fragment key={`${key}-q-${idx}`}>
                  {idx > 0 ? <br /> : null}
                  {renderInline(line, `${key}-q-${idx}`)}
                </Fragment>
              ))}
            </blockquote>
          );
        }
        if (block.kind === 'ul') {
          return (
            <ul key={key}>
              {block.items.map((item, idx) => (
                <li key={`${key}-li-${idx}`}>{renderInline(item, `${key}-li-${idx}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.kind === 'ol') {
          return (
            <ol key={key}>
              {block.items.map((item, idx) => (
                <li key={`${key}-oli-${idx}`}>{renderInline(item, `${key}-oli-${idx}`)}</li>
              ))}
            </ol>
          );
        }
        if (block.kind === 'table') {
          return (
            <div key={key} className="ib-md-table-wrap">
              <table className="ib-md-table">
                <thead>
                  <tr>
                    {block.headers.map((header, idx) => (
                      <th key={`${key}-th-${idx}`} scope="col">
                        {renderInline(header, `${key}-th-${idx}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIdx) => (
                    <tr key={`${key}-tr-${rowIdx}`}>
                      {block.headers.map((_, colIdx) => (
                        <td key={`${key}-td-${rowIdx}-${colIdx}`}>
                          {renderInline(row[colIdx] ?? '', `${key}-td-${rowIdx}-${colIdx}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return <p key={key}>{renderInline(block.text, key)}</p>;
      })}
    </div>
  );
}
