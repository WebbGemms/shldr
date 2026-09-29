import assert from 'node:assert/strict';
import { normalizeEmail } from '../lib/hostinger-email';
import { buildImportAccountChoiceHtml } from '../lib/email-templates';

assert.equal(normalizeEmail('Tyler <TYLER@example.com>'), 'tyler@example.com');
assert.equal(normalizeEmail(' invalid '), null);

const html = buildImportAccountChoiceHtml({
  subject: 'Flight <confirmation>',
  choices: [{ accountName: 'Work & Co', url: 'https://example.com/choose?account=1' }],
});
assert.match(html, /Import to Work &amp; Co/);
assert.match(html, /Flight &lt;confirmation&gt;/);
assert.doesNotMatch(html, /Flight <confirmation>/);

console.log('Reservation email helpers passed');
