# Mailcow MCP — Jurono fork

An MCP stdio server for the Mailcow API, forked from [leolilley/mailcow_mcp](https://github.com/leolilley/mailcow_mcp). Jurono uses this server behind its MCP gateway. Tools include domain, mailbox, user, DKIM, queue and log operations, plus connection checks.

## Setup

Requires Node.js 22 or later. Create an API key in Mailcow and restrict it to the IP addresses of the MCP server. Use a read-only key when changes are unnecessary. Set credentials in your secret manager, not in this repository.

```sh
npm ci
npm run build
MAILCOW_API_URL=https://mail.example.com MAILCOW_API_KEY=... npm start
```

The process uses standard input and output for MCP. In Jurono production the gateway supplies the URL and obtains the API key from its secret store. The MCP client must have access to the server's standard input and output.

## Current limitations

- The upstream email tools simulate delivery. They are disabled and cannot send email.
- Sync-job tools are disabled because their upstream implementation uses an API schema that changed in Mailcow 2026-11.
- The API key determines access at Mailcow. The upstream internal permission checks are placeholders and must not be used as an authorization boundary; protect access to the MCP server itself.
- Domain and mailbox listing and the API connection check were verified against Jurono's Mailcow server. Other operations, especially writes and deletions, have not been individually verified against production.
- Server logging is suppressed to prevent credentials or MCP input from leaking into logs or corrupting the stdio protocol. This does not provide an audit trail; use Mailcow's own API logs.

HTTP 200 responses containing Mailcow `danger` or `error` messages are treated as failures. Tools that delete mailboxes, domains, or queue items can permanently delete data.

## Development

```sh
npm ci
npm run build
npm test -- --runInBand
npm run test:integration
npm audit --omit=dev
```

`tests/integration/server-startup.test.js` is inherited from upstream; the production configuration should also be tested through an MCP client and a Mailcow test instance. Do not use production for destructive tests.

The production dependency audit has no known findings at the time of this update. The upstream development toolchain still has audit findings; review `npm audit` before using it in a sensitive environment.
