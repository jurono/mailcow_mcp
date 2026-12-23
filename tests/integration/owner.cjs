const { workspace } = require('../../dist/src/owner');
const assert = require('node:assert/strict');
const profiles = ['a@test.example', 'b@test.example'].map((user) => ({
  user,
  permissions: ['read'],
}));
const raw = Buffer.from('Content-Type: text/html\r\n\r\n<p>Hello</p>');
const m = {
  uid: 1,
  flags: [],
  size: raw.length,
  source: raw,
  bodyStructure: {
    type: 'multipart/mixed',
    childNodes: [
      { part: '1', type: 'text/html' },
      { part: '2', type: 'image/png', size: 3 },
    ],
  },
  envelope: { messageId: '<a@test>' },
  internalDate: new Date(),
};
const run = workspace(profiles, () => ({
  on() {},
  close() {},
  async connect() {},
  async mailboxOpen(path, opts) {
    assert.ok(opts.readOnly);
    return { uidValidity: 5 };
  },
  async fetchOne() {
    return m;
  },
  async search() {
    return [1];
  },
  async fetchAll() {
    return [m];
  },
  async download() {
    return { content: [Buffer.from('abc')] };
  },
}));
(async () => {
  const ref = { uid: 1, uid_validity: '5' };
  assert.equal((await run('read_email', ref)).text, 'Hello');
  await assert.rejects(
    run('read_email', { ...ref, account: 'x@test.example' }),
    /Unauthorized/
  );
  await assert.rejects(
    run('read_email', { ...ref, uid_validity: '6' }),
    /Stale/
  );
  assert.equal(
    (await run('get_attachment', { ...ref, part: '2' })).base64,
    'YWJj'
  );
  await assert.rejects(run('get_attachment', { ...ref, part: '1' }), /missing/);
  const args = {
    accounts: profiles.map((p) => p.user),
    folders: ['INBOX', 'Sent'],
  };
  const search = await run('search_emails', args);
  assert.equal(search.messages.length, 2);
  assert.equal(search.messages[0].locations.length, 2);
  assert.equal(
    (await run('read_thread', { ...args, ...ref })).messages.length,
    2
  );
})();
