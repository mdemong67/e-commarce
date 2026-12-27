import React from 'react';
import { sanitizeProductRichHtml } from './catalogValidation';

/**
 * Product Description Rendering with 100% WYSIWYG parity.
 * Uses .product-rich-desc class defined in index.css ensuring:
 * - Enter creates clean normal line without any extra paragraph gap.
 * - Shift + Enter creates pure line break with exact text line-height.
 * - Zero extra top/bottom margins on headings, lists, paragraphs and breaks.
 */
export const PRODUCT_PROSE_CLASS = 'product-rich-desc';

export const sanitizeRichHtml = (rawHtml: string): string => {
  return sanitizeProductRichHtml(rawHtml);
};

export const stripHtmlToText = (rawHtml: string): string => {
  if (!rawHtml) return '';
  return rawHtml
    .replace(/<[^>]*>?/gm, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
};

export const renderRichDescription = (text: any) => {
  if (!text) return null;
  const str = typeof text === 'string' ? text : String(text);
  if (!str.trim()) return null;

  const hasHtml = /<[a-z][\s\S]*>/i.test(str);

  if (hasHtml) {
    return (
      <div
        className="product-rich-desc max-w-none overflow-x-auto"
        dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(str) }}
      />
    );
  }

  const segments = str.split(/(\*\*[\s\S]*?\*\*|<b>[\s\S]*?<\/b>|<strong>[\s\S]*?<\/strong>|\*[\s\S]*?\*)/gi);

  return (
    <div className="product-rich-desc whitespace-pre-line max-w-none">
      {segments.map((segment, idx) => {
        if (!segment) return null;
        const lower = segment.toLowerCase();
        if (
          (segment.startsWith('**') && segment.endsWith('**') && segment.length >= 4) ||
          (lower.startsWith('<b>') && lower.endsWith('</b>')) ||
          (lower.startsWith('<strong>') && lower.endsWith('</strong>'))
        ) {
          let inner = segment;
          if (segment.startsWith('**')) inner = segment.slice(2, -2);
          else if (lower.startsWith('<b>')) inner = segment.slice(3, -4);
          else if (lower.startsWith('<strong>')) inner = segment.slice(8, -9);

          return (
            <strong key={idx} className="font-semibold text-slate-800">
              {inner}
            </strong>
          );
        }

        if (segment.startsWith('*') && segment.endsWith('*') && segment.length >= 2 && !segment.startsWith('**')) {
          return <em key={idx} className="italic text-slate-700">{segment.slice(1, -1)}</em>;
        }

        return segment;
      })}
    </div>
  );
};

export const getSpecList = (specs: any): { key: string; value: string }[] => {
  if (!specs) return [];
  if (typeof specs === 'string') {
    try {
      const parsed = JSON.parse(specs);
      return getSpecList(parsed);
    } catch {
      return [];
    }
  }
  if (Array.isArray(specs)) {
    return specs
      .filter((s) => s && typeof s === 'object' && (s.key || s.name))
      .map((s) => ({
        key: String(s.key || s.name || ''),
        value: String(s.value || s.val || ''),
      }));
  }
  if (typeof specs === 'object' && specs !== null) {
    return Object.entries(specs).map(([key, value]) => ({
      key: String(key),
      value: typeof value === 'object' ? JSON.stringify(value) : String(value ?? ''),
    }));
  }
  return [];
};
