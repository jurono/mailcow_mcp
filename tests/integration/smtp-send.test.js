#!/usr/bin/env node
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');
const { SMTPServer } = require('smtp-server');

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mailcow-smtp-test-'));
  const cert = path.join(tmp, 'cert.pem');
  const key = path.join(tmp, 'key.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', key, '-out', cert], { stdio: 'ignore' });
  const messages = [];
  const smtp = new SMTPServer({
    key: fs.readFileSync(key), cert: fs.readFileSync(cert),
    onAuth(auth, _session, callback) { return ['sender@example.test', 'devops@example.test'].includes(auth.username) && auth.password === 'test-pass' ? callback(null, { user: auth.username }) : callback(new Error('Invalid credentials')); },
    onData(stream, _session, callback) { let message = ''; stream.on('data', chunk => { message += chunk; }); stream.on('end', () => { messages.push(message); callback(null, 'accepted'); }); },
  });
  await new Promise(resolve => smtp.listen(0, resolve));
  const api = http.createServer((_req, res) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify([{ username: 'sender@example.test', active: 1 }, { username: 'devops@example.test', active: 1 }, { username: 'disabled@example.test', active: 0 }])); });
  await new Promise(resolve => api.listen(0, '127.0.0.1', resolve));
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
  const transport = new StdioClientTransport({
    command: process.execPath, args: [path.join(__dirname, '../../dist/src/index.js')], stderr: 'pipe',
    env: { ...process.env, NODE_EXTRA_CA_CERTS: cert, SMTP_HOST: 'localhost', SMTP_PORT: String(smtp.server.address().port), SMTP_USER: 'sender@example.test', SMTP_PASS: 'test-pass', MAILCOW_SHARED_PASSWORD_ENABLED: 'true', MAILCOW_API_URL: `http://127.0.0.1:${api.address().port}`, MAILCOW_API_KEY: 'synthetic-mailcow-api-key-for-testing-123456' },
  });
  const client = new Client({ name: 'smtp-integration', version: '1' });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert(tools.some(t => t.name === 'send_email'));
    const input = { to: ['recipient@example.test'], subject: 'SMTP integration test', body: 'Local test message' };
    for (let i = 0; i < 2; i++) {
      const result = await client.callTool({ name: 'send_email', arguments: input });
      assert(!result.isError, JSON.stringify(result));
      assert.equal(JSON.parse(result.content[0].text).status, 'accepted');
    }
    assert.equal(messages.length, 2, 'identical requests must not be cached');
    assert(messages[0].includes('Local test message'));
    const devops = await client.callTool({ name: 'send_email', arguments: { ...input, account: 'devops@example.test' } });
    assert(!devops.isError, JSON.stringify(devops));
    assert.equal(JSON.parse(devops.content[0].text).account, 'devops@example.test');
    assert.equal(messages.length, 3);
    const rejected = await client.callTool({ name: 'send_email', arguments: { ...input, from: 'someone@example.test' } });
    assert(rejected.isError);
    assert.equal(messages.length, 3);
    console.log('SMTP TLS authentication, real submission, repeated sends and sender restriction passed');
  } finally {
    await client.close();
    await new Promise(resolve => smtp.close(resolve));
    await new Promise(resolve => api.close(resolve));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
