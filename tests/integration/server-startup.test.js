#!/usr/bin/env node
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { APIClient } = require('../../dist/src/api/client.js');

(async () => {
  const key = 'synthetic-mailcow-api-key-for-testing-123456';
  let sawKey = false;
  const server = http.createServer((req, res) => {
    sawKey = req.headers['x-api-key'] === key;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(req.method === 'POST' ? [{ type: 'danger', msg: ['rejected'] }] : []));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(__dirname, '../../dist/src/index.js')],
    env: { ...process.env, MAILCOW_API_URL: url, MAILCOW_API_KEY: key, MAILCOW_API_ACCESS_TYPE: 'read-write', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '', IMAP_HOST: '', IMAP_USER: '', IMAP_PASS: '' },
    stderr: 'pipe',
  });
  const client = new Client({ name: 'integration-test', version: '1' });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert(tools.some(tool => tool.name === 'list_domains'));
    assert(!tools.some(tool => tool.name === 'send_email' || tool.name.includes('sync_job')));
    const result = await client.callTool({ name: 'test_api_connection', arguments: {} });
    assert(!result.isError, 'mock API connection should succeed');
    assert(sawKey, 'API request must use the configured key');
    const api = new APIClient({ url, key, timeout: 2000 });
    await assert.rejects(api.post('/failure', {}), /Mailcow rejected the API operation/);
    console.log('MCP startup, API authentication, disabled tools and Mailcow error handling passed');
  } finally {
    await client.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
