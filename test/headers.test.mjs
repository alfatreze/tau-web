// Cloudflare puts these headers on "not found" answers too: a long life would keep a page broken for whoever loads it during a deploy.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
test('no file may be kept without asking again', () => assert.doesNotMatch(fs.readFileSync(new URL('../public/_headers', import.meta.url), 'utf8'), /cache-control:(?!\s*no-store)/i));
