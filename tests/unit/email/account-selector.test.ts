import { createAccountSelector } from '../../../src/tools/email/account-selector';

describe('mail account selection', () => {
  it('only selects active Mailcow mailboxes using normalized addresses', async () => {
    const selector = createAccountSelector('hello@example.test', true, async () => [
      { username: 'hello@example.test', active: 1 }, { username: 'devops@example.test', active: '1' }, { username: 'disabled@example.test', active: 0 },
    ]);
    expect(await selector.list()).toEqual(['hello@example.test', 'devops@example.test']);
    expect(await selector.resolve('DEVOPS@example.test')).toBe('devops@example.test');
    await expect(selector.resolve('disabled@example.test')).rejects.toThrow();
    await expect(selector.resolve('outside@example.test')).rejects.toThrow();
  });
  it('defaults to the configured mailbox and restricts selection when shared access is disabled', async () => {
    const get = jest.fn();
    const selector = createAccountSelector('hello@example.test', false, get);
    expect(await selector.resolve()).toBe('hello@example.test');
    await expect(selector.resolve('devops@example.test')).rejects.toThrow();
    expect(get).not.toHaveBeenCalled();
  });
  it('rejects malformed or unavailable mailbox records', async () => {
    const selector = createAccountSelector('hello@example.test', true, async () => [{ username: 'not-an-email', active: 1 }]);
    expect(await selector.list()).toEqual([]);
    await expect(selector.resolve('invalid\n@example.test')).rejects.toThrow();
  });
});
