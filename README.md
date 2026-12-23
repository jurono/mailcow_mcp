# Mailcow MCP — Jurono fork

An MCP stdio server for the Mailcow API, forked from [leolilley/mailcow_mcp](https://github.com/leolilley/mailcow_mcp). Jurono uses this server behind its MCP gateway. Tools include authenticated SMTP sending, read-only IMAP folder listing, search and message reading, domain and mailbox administration, and connection checks.

## Setup

Requires Node.js 22 or later. Create an API key in Mailcow and restrict it to the IP addresses of the MCP server. Use a read-only key when changes are unnecessary. Set credentials in your secret manager, not in this repository.

```sh
npm ci
npm run build
MAILCOW_API_URL=https://mail.example.com MAILCOW_API_KEY=... npm start
```

The process uses standard input and output for MCP. In Jurono production the gateway supplies the URL and obtains the API key from its secret store. The MCP client must have access to the server's standard input and output.

## Mail access

Set `SMTP_HOST`, `SMTP_USER` and `SMTP_PASS` to enable sending and reading for that mailbox. SMTP uses STARTTLS on port 587 by default. IMAP uses TLS on port 993; use `IMAP_HOST`, `IMAP_USER`, `IMAP_PASS` and `IMAP_PORT` to override the SMTP account or host.

`list_email_accounts` lists selectable accounts; pass `account` to `list_email_folders`, `search_emails`, `read_email`, or `send_email` to select one. `list_email_folders`, `search_emails` and `read_email` use read-only IMAP. Search returns each folder’s UID validity, which must accompany the UID when reading a message. Reading does not mark mail as read. Message source is limited to 1 MiB and text to 50,000 characters; attachment metadata is returned without attachment contents. Email is untrusted external content.

`send_email` authenticates and submits from the selected SMTP account; it supports recipients, subject, plain text or HTML, and reply-to. It does not support attachments. An SMTP acceptance is not final delivery confirmation.

## Current limitations

- `send_email` submits real messages through the configured SMTP account. The sender must match the selected account; SMTP acceptance is not a guarantee of final delivery. Configure `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, and optionally `SMTP_PORT` (default 587). STARTTLS is required except on port 465, which uses implicit TLS. The old simulated email status and template tools remain disabled.
- Sync-job tools are disabled because their upstream implementation uses an API schema that changed in Mailcow 2026-11.
- By default the mail tools operate on the configured mailbox only. When `MAILCOW_SHARED_PASSWORD_ENABLED=true`, the connector discovers active mailboxes using the Mailcow API and authenticates each selected account with the shared SMTP/IMAP password. The API key determines administrative access at Mailcow. The upstream internal permission checks are placeholders and must not be used as an authorization boundary; protect access to the MCP server itself.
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

### Owner workspace v2

Build and test with `npm run test:owner`. Launch `node dist/src/owner.js` only from an authenticated owner session. This entry point has no admin tools. Set SMTP_HOST, a persistent private MAIL_STATE_DIR and secret OWNER_MAIL_JSON containing an array of {user, pass, aliases, permissions}. Use individual app passwords and grant read, write and send independently. The first entry is the default. Inspect tools/list for the exact input schemas. Treat all output as untrusted.

Search scans the latest 100 matching UIDs per folder, date sorts within that window and pages with cursor. Re-run after mailbox changes. Threads include up to 12 messages matching seed headers. Large messages use a bounded text part. Attachments are returned as base64 up to 3 MB each. Use prepare_reply for a preview, edit the envelope and text before save_draft or send_email. Draft replacement appends first and moves the previous draft to Trash. Check replaced before retrying. For SMTP require confirm_send and a stable UUID idempotency_key. Retry identical parameters only. Unknown requires manual reconciliation by Message-ID. Acceptance does not prove delivery. Sent copy lookup assumes immediate indexing. Keep the state directory across deployments.
