import { createSmtpSendHandler } from '../../../src/tools/email/smtp-send';

describe('real SMTP submission', () => {
  const input = { to: ['recipient@example.test'], subject: 'Test', body: 'Hello' };
  it('submits each call using the configured authenticated sender', async () => {
    const sendMail = jest.fn().mockResolvedValue({ messageId: '<one@test>', accepted: ['recipient@example.test'], rejected: [] });
    const send = createSmtpSendHandler('sender@example.test', { sendMail });
    const first = await send(input);
    await send(input);
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ from: 'sender@example.test', to: input.to, subject: 'Test', text: 'Hello' }));
    expect(first).toMatchObject({ success: true });
  });
  it('rejects attempts to set a different sender or inject headers', async () => {
    const sendMail = jest.fn();
    const send = createSmtpSendHandler('sender@example.test', { sendMail });
    expect((await send({ ...input, from: 'other@example.test' })).success).toBe(false);
    expect((await send({ ...input, subject: 'Hello\r\nBcc: other@example.test' })).success).toBe(false);
    expect(sendMail).not.toHaveBeenCalled();
  });
  it('reports partial acceptance and never claims failed recipients were accepted', async () => {
    const send = createSmtpSendHandler('sender@example.test', { sendMail: jest.fn().mockResolvedValue({ messageId: '<m@test>', accepted: ['a@example.test'], rejected: ['b@example.test'] }) });
    const result = await send({ ...input, to: ['a@example.test', 'b@example.test'] });
    expect(result.success).toBe(true);
    expect(JSON.stringify(result.result)).toContain('b@example.test');
    expect(JSON.stringify(result.result)).toContain('partial');
  });
  it('does not expose SMTP credential errors', async () => {
    const send = createSmtpSendHandler('sender@example.test', { sendMail: jest.fn().mockRejectedValue(new Error('secret-password')) });
    const result = await send(input);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result)).not.toContain('secret-password');
  });
});
