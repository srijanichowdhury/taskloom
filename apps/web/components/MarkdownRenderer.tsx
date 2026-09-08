'use client';

import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Copy, Check } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
}

export function stripAnsiCodes(str: string): string {
  if (!str) return '';
  return str.replace(/[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nry=><]/g, '');
}

export function CodeBlockWithCopy({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const cleanCode = stripAnsiCodes(code);

  const handleCopy = () => {
    navigator.clipboard.writeText(cleanCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      style={{
        margin: '14px 0',
        borderRadius: '10px',
        overflow: 'hidden',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        background: '#070a12',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.4)',
      }}
    >
      {/* Code Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 16px',
          background: 'rgba(30, 41, 59, 0.7)',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          fontSize: '12px',
          fontFamily: 'JetBrains Mono, monospace',
          color: '#94a3b8',
        }}
      >
        <span style={{ fontWeight: 600, color: '#c4b5fd' }}>{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          style={{
            background: 'none',
            border: 'none',
            color: copied ? '#34d399' : '#cbd5e1',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '12px',
            padding: '2px 8px',
            borderRadius: '4px',
            transition: 'color 0.2s',
          }}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          <span>{copied ? 'Copied!' : 'Copy'}</span>
        </button>
      </div>

      {/* Code Body */}
      <pre
        style={{
          margin: 0,
          padding: '16px',
          overflowX: 'auto',
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: '13px',
          lineHeight: 1.65,
          color: '#e2e8f0',
          whiteSpace: 'pre',
          tabSize: 2,
        }}
      >
        <code>{cleanCode}</code>
      </pre>
    </div>
  );
}

export default function MarkdownRenderer({ content }: MarkdownRendererProps) {
  const processedContent = parseAndCleanContent(content);

  return (
    <div className="markdown-body" style={{ color: '#f8fafc', fontSize: '14px', lineHeight: 1.7 }}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const codeText = String(children).replace(/\n$/, '');
            const isInline = !match && !codeText.includes('\n');

            if (isInline) {
              return (
                <code
                  style={{
                    background: 'rgba(139, 92, 246, 0.15)',
                    color: '#67e8f9',
                    border: '1px solid rgba(139, 92, 246, 0.3)',
                    padding: '2px 6px',
                    borderRadius: '5px',
                    fontSize: '13px',
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                  {...props}
                >
                  {children}
                </code>
              );
            }

            return (
              <CodeBlockWithCopy language={match ? match[1] : ''} code={codeText} />
            );
          },
          h1({ children }) {
            return <h1 style={{ fontSize: '20px', fontWeight: 800, color: '#f8fafc', marginTop: '16px', marginBottom: '10px' }}>{children}</h1>;
          },
          h2({ children }) {
            return <h2 style={{ fontSize: '17px', fontWeight: 700, color: '#f8fafc', marginTop: '14px', marginBottom: '8px' }}>{children}</h2>;
          },
          h3({ children }) {
            return <h3 style={{ fontSize: '15px', fontWeight: 700, color: '#c4b5fd', marginTop: '12px', marginBottom: '6px' }}>{children}</h3>;
          },
          p({ children }) {
            return <p style={{ marginBottom: '10px', marginTop: 0 }}>{children}</p>;
          },
          ul({ children }) {
            return <ul style={{ paddingLeft: '20px', marginBottom: '10px' }}>{children}</ul>;
          },
          ol({ children }) {
            return <ol style={{ paddingLeft: '20px', marginBottom: '10px' }}>{children}</ol>;
          },
          li({ children }) {
            return <li style={{ marginBottom: '4px' }}>{children}</li>;
          },
          blockquote({ children }) {
            return (
              <blockquote
                style={{
                  borderLeft: '3px solid #8b5cf6',
                  paddingLeft: '14px',
                  color: '#cbd5e1',
                  margin: '12px 0',
                  background: 'rgba(139, 92, 246, 0.08)',
                  paddingTop: '6px',
                  paddingBottom: '6px',
                  borderRadius: '0 8px 8px 0',
                }}
              >
                {children}
              </blockquote>
            );
          },
        }}
      >
        {processedContent}
      </ReactMarkdown>
    </div>
  );
}

function parseAndCleanContent(raw: string): string {
  if (!raw) return '';
  let str = stripAnsiCodes(raw.trim());

  // If raw string is JSON format like {"thought": "...", "final_answer": "..."} or escaped JSON
  if (str.startsWith('{') && (str.includes('"final_answer"') || str.includes('"thought"'))) {
    try {
      const parsed = JSON.parse(str);
      if (parsed.final_answer) {
        return cleanEscapedNewlines(parsed.final_answer);
      }
      if (parsed.thought && !parsed.action) {
        return cleanEscapedNewlines(parsed.thought);
      }
    } catch {
      // Regex extraction if JSON.parse fails
      const finalMatch = str.match(/"final_answer"\s*:\s*"([\s\S]*?)"\s*\}?\s*$/) ||
                         str.match(/"final_answer"\s*:\s*"([\s\S]*?)"\s*,\s*"/);
      if (finalMatch) {
        return cleanEscapedNewlines(finalMatch[1]);
      }
    }
  }

  return cleanEscapedNewlines(str);
}

function cleanEscapedNewlines(str: string): string {
  if (typeof str !== 'string') return '';
  return stripAnsiCodes(
    str
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\')
  );
}
