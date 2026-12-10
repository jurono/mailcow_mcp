import { z } from 'zod';
import type { ToolHandlerResult } from '../../types';

const address = z.string().email().max(254).refine(value => !/[\r\n]/.test(value));
const emailInput = z.object({
  from: address.optional(),
  to: z.array(address).min(1).max(100),
  cc: z.array(address).max(50).optional(),
  bcc: z.array(address).max(50).optional(),
  subject: z.string().min(1).max(998).refine(value => !/[\r\n]/.test(value)),
  body: z.string().min(1).max(100000),
  body_type: z.enum(['plain', 'html']).optional(),
  reply_to: address.optional(),
}).strict();

type SmtpResult = { messageId: string; accepted: Array<string | { address: string }>; rejected: Array<string | { address: string }> };
export type MailTransport = { sendMail: (options: any) => Promise<SmtpResult> };
const addresses = (values: SmtpResult['accepted']) => values.map(value => typeof value === 'string' ? value : value.address);

export const sendEmailSchema = {
  type: 'object' as const,
  properties: {
    account: { type: 'string' as const, description: 'Mailbox to authenticate as and send from' },
    from: { type: 'string' as const, description: 'Optional; must match the configured SMTP account.' },
    to: { type: 'array' as const, items: { type: 'string' as const }, minItems: 1, maxItems: 100 },
    cc: { type: 'array' as const, items: { type: 'string' as const }, maxItems: 50 },
    bcc: { type: 'array' as const, items: { type: 'string' as const }, maxItems: 50 },
    subject: { type: 'string' as const, minLength: 1, maxLength: 998 },
    body: { type: 'string' as const, minLength: 1, maxLength: 100000 },
    body_type: { type: 'string' as const, enum: ['plain', 'html'] },
    reply_to: { type: 'string' as const },
  },
  required: ['to', 'subject', 'body'],
  additionalProperties: false,
};

export function createSmtpSendHandler(sender: string, transport: MailTransport) {
  return async (input: unknown): Promise<ToolHandlerResult> => {
    const parsed = emailInput.safeParse(input);
    if (!parsed.success || (parsed.data.from && parsed.data.from.toLowerCase() !== sender.toLowerCase())) {
      return { success: false, error: { code: -32602, message: 'Invalid message or sender does not match the configured SMTP account' } };
    }
    const data = parsed.data;
    try {
      const result = await transport.sendMail({
        from: sender, to: data.to, cc: data.cc, bcc: data.bcc,
        subject: data.subject, replyTo: data.reply_to,
        ...(data.body_type === 'html' ? { html: data.body } : { text: data.body }),
        disableFileAccess: true, disableUrlAccess: true,
      });
      const accepted = addresses(result.accepted);
      const rejected = addresses(result.rejected);
      if (!accepted.length) return { success: false, error: { code: -32000, message: 'SMTP server rejected all recipients; no message was accepted' } };
      return { success: true, result: { content: [{ type: 'text', text: JSON.stringify({ status: rejected.length ? 'partially_accepted' : 'accepted', messageId: result.messageId, accepted, rejected, note: 'Accepted by the SMTP server; final delivery is not guaranteed.' }) }] } };
    } catch {
      return { success: false, error: { code: -32000, message: 'SMTP submission failed. Delivery may be uncertain if the connection was interrupted; check the mail queue before retrying.' } };
    }
  };
}
