import { z } from 'zod';

const address = z.string().email().max(254).refine(v => !/[\r\n]/.test(v));
type MailboxRecord = { username?: unknown; active?: unknown };

export function createAccountSelector(defaultAccount: string, shared: boolean, getMailboxes: () => Promise<MailboxRecord[]>) {
  const list = async (): Promise<string[]> => {
    if (!shared) return [defaultAccount.toLowerCase()];
    const records = await getMailboxes();
    if (!Array.isArray(records)) throw new Error('Mailbox inventory is unavailable');
    return [...new Set(records.filter(r => String(r.active) === '1' || r.active === true)
      .map(r => address.safeParse(r.username)).filter(r => r.success).map(r => r.data.toLowerCase()))];
  };
  return {
    list,
    resolve: async (account?: unknown): Promise<string> => {
      const p = address.safeParse(account === undefined ? defaultAccount : account);
      if (!p.success) throw new Error('Invalid mailbox account');
      const value = p.data.toLowerCase();
      if (!(await list()).includes(value)) throw new Error('Mailbox is not an active configured account');
      return value;
    },
  };
}
