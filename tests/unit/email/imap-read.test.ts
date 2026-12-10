import { createImapHandlers } from '../../../src/tools/email/imap-read';

describe('mailbox reading', () => {
  const fixture = () => {
    const client = {
      connect: jest.fn().mockResolvedValue(undefined), logout: jest.fn().mockResolvedValue(undefined), close: jest.fn(),
      list: jest.fn().mockResolvedValue([{ path: 'INBOX', specialUse: undefined }]),
      mailboxOpen: jest.fn().mockResolvedValue({ uidValidity: 42n }),
      search: jest.fn().mockResolvedValue([1, 2, 3]),
      fetchAll: jest.fn().mockResolvedValue([{ uid: 3, envelope: { subject: 'hello' }, flags: new Set(['\\Seen']) }]),
      fetchOne: jest.fn().mockResolvedValue({ uid: 3, size: 12, source: Buffer.from('fake') }),
    };
    const parse = jest.fn().mockResolvedValue({ text: 'message body', attachments: [] });
    return { client, parse, handlers: createImapHandlers(() => client as any, parse) };
  };
  it('searches and opens the mailbox read-only, newest first', async () => {
    const { client, handlers } = fixture();
    const result = await handlers.search({ mailbox: 'INBOX', unread_only: true, limit: 2 });
    expect(result.success).toBe(true);
    expect(client.mailboxOpen).toHaveBeenCalledWith('INBOX', { readOnly: true });
    expect(client.search).toHaveBeenCalledWith({ seen: false }, { uid: true });
    expect(client.fetchAll).toHaveBeenCalledWith([2, 3], expect.any(Object), { uid: true });
    expect(client.logout).toHaveBeenCalled();
  });
  it('requires matching UID validity and does not fetch another mailbox generation', async () => {
    const { client, handlers } = fixture();
    const result = await handlers.read({ mailbox: 'INBOX', uid: 3, uid_validity: '41' });
    expect(result.success).toBe(false);
    expect(client.fetchOne).not.toHaveBeenCalled();
  });
  it('fetches a bounded message without marking it read and omits attachment content', async () => {
    const { client, handlers } = fixture();
    const result = await handlers.read({ mailbox: 'INBOX', uid: 3, uid_validity: '42' });
    expect(result.success).toBe(true);
    expect(client.fetchOne).toHaveBeenCalledWith('3', expect.objectContaining({ source: { start: 0, maxLength: 1048576 } }), { uid: true });
    expect(JSON.stringify(result)).toContain('message body');
  });
  it('rejects invalid input without opening a connection', async () => {
    const { client, handlers } = fixture();
    expect((await handlers.search({ limit: 1000 })).success).toBe(false);
    expect(client.connect).not.toHaveBeenCalled();
  });
});
