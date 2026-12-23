import sanitize from 'sanitize-html';
import { convert } from 'html-to-text';
import { simpleParser } from 'mailparser';

export async function decode(source: Buffer) {
  return simpleParser(source, {
    skipImageLinks: true,
    skipTextToHtml: true,
    skipHtmlToText: true,
    keepCidLinks: true,
  });
}

export function readable(parsed: any, partial = false, includeHtml = false) {
  const plain = String(parsed.text || '');
  const html = sanitize(parsed.html || '', {
    allowedTags: [
      'p',
      'div',
      'br',
      'strong',
      'em',
      'blockquote',
      'ul',
      'ol',
      'li',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'a',
      'pre',
      'h1',
      'h2',
      'h3',
    ],
    allowedAttributes: { a: ['href'] },
    allowedSchemes: ['https', 'http', 'mailto'],
    allowProtocolRelative: false,
    nestingLimit: 48,
    nonTextTags: [
      'script',
      'style',
      'textarea',
      'option',
      'iframe',
      'svg',
      'head',
    ],
  });
  const text = plain.trim()
    ? plain
    : convert(html, {
        wordwrap: false,
        selectors: [{ selector: 'table', format: 'dataTable' }],
      });
  const encrypted = /encrypted|pkcs7-mime/i.test(
    parsed.headers?.get('content-type')?.value || ''
  );
  const truncated =
    partial || text.length > 50000 || (includeHtml && html.length > 50000);
  return {
    text: text.slice(0, 50000),
    plain: plain.slice(0, 50000) || null,
    ...(includeHtml ? { html: html.length <= 50000 ? html : null } : {}),
    truncated,
    body_status: text.trim()
      ? truncated
        ? 'partial'
        : 'available'
      : encrypted
        ? 'encrypted'
        : partial
          ? 'incomplete'
          : 'empty_or_unsupported',
    in_reply_to: parsed.inReplyTo,
    references: parsed.references,
    message_id: parsed.messageId,
    reply_to: parsed.replyTo?.value,
    date: parsed.date,
  };
}
