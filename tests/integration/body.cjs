const { decode, readable } = require('../../dist/src/tools/email/body');
const assert = require('node:assert/strict');
(async () => {
  const html =
    '<p>Grüße</p><blockquote>Reply</blockquote><img src="https://tracker.test"><script>evil()</script><a href="https://example.org">Link</a>';
  const part =
    'Content-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n' +
    Buffer.from(html).toString('base64');
  for (const msg of [
    part,
    'Content-Type: multipart/mixed; boundary=a\r\n\r\n--a\r\nContent-Type: multipart/alternative; boundary=b\r\n\r\n--b\r\n' +
      part +
      '\r\n--b--\r\n--a--',
  ]) {
    const result = readable(await decode(Buffer.from(msg)), false, true);
    assert.match(result.text, /Grüße/);
    assert.match(result.text, /example.org/);
    assert.doesNotMatch(JSON.stringify(result), /tracker|evil/);
  }
  assert.equal(
    readable(
      await decode(
        Buffer.from(
          'Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nGr=C3=BC=C3=9Fe'
        )
      )
    ).text,
    'Grüße'
  );
  assert.equal(readable({ text: 'a'.repeat(50001) }).truncated, true);
  assert.equal(readable({}).body_status, 'empty_or_unsupported');
})();
