const { workspace } = require('../../dist/src/owner');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { simpleParser } = require('mailparser');
process.env.MAIL_STATE_DIR = require('fs').mkdtempSync('/tmp/mailqa-');
const account = 'a@test.example';
const copies = [],
  smtp = [];
const factory = () => ({
  on() {},
  close() {},
  async connect() {},
  async list() {
    return ['Drafts', 'Trash', 'Sent'].map((path) => ({
      path,
      specialUse: '\\' + path,
    }));
  },
  async mailboxOpen() {
    return { uidValidity: 5 };
  },
  async fetchOne() {
    return { flags: new Set(['\\Draft']) };
  },
  async search() {
    return [];
  },
  async append(folder, raw) {
    copies.push(folder);
    return { uid: 1, uidValidity: 5n };
  },
  capabilities: new Set(['MOVE']),
  async messageMove() {
    return { uidMap: new Map([[1, 2]]) };
  },
});
const run = workspace(
  [{ user: account, aliases: [], permissions: ['read', 'write', 'send'] }],
  factory,
  async (u, raw) => {
    smtp.push(raw);
    return { accepted: [account], rejected: [] };
  }
);
(async () => {
  const draft = {
    from: account,
    account,
    to: [account],
    text: 'Grüße',
    subject: 'Test',
  };
  const saved = await run('save_draft', draft);
  assert.equal(
    (
      await run('save_draft', {
        ...draft,
        replace: {
          mailbox: saved.mailbox,
          uid: saved.uid,
          uid_validity: saved.uid_validity,
        },
      })
    ).replaced,
    true
  );
  assert.equal(smtp.length, 0);
  const args = { ...draft, confirm_send: true, idempotency_key: randomUUID() };
  assert.equal((await run('send_email', args)).status, 'accepted');
  assert.equal((await run('send_email', args)).replay, true);
  assert.equal(smtp.length, 1);
  assert.deepEqual(copies, ['Drafts', 'Drafts', 'Sent']);
  assert.equal((await simpleParser(smtp[0])).text.trim(), draft.text);
  await assert.rejects(
    run('send_email', { ...args, text: 'changed' }),
    /conflict/
  );
  for (const [error, status] of [
    [{}, 'unknown'],
    [{ responseCode: 550 }, 'failed'],
  ]) {
    const fake = workspace(
      [{ user: account, permissions: ['read', 'send'] }],
      factory,
      async () => {
        throw error;
      }
    );
    assert.equal(
      (await fake('send_email', { ...args, idempotency_key: randomUUID() }))
        .status,
      status
    );
  }
})();
