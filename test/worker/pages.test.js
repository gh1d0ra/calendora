// Pages: an address that doesn't exist must never come back as an untyped, empty response (Safari on iPhone
// can offer that as a download instead of showing a page).
import { SELF } from 'cloudflare:test';
import { expect, test } from 'vitest';

const get = (path, accept) => SELF.fetch(`https://calendora.test${path}`, { headers: { Accept: accept }, redirect: 'manual' });

test('the app itself is served as a page', async () => {
  const res = await get('/', 'text/html,*/*;q=0.8');
  expect(res.status).toBe(200);
  expect(res.headers.get('Content-Type')).toContain('text/html');
  await res.text();
});

test('opening an unknown address goes to the app and keeps the query (invite links)', async () => {
  const res = await get('/no/such/page?invite=abc', 'text/html,*/*;q=0.8');
  expect(res.status).toBe(302);
  expect(res.headers.get('Location')).toBe('/?invite=abc');
});

test('a missing file is a plain-text 404', async () => {
  const res = await get('/missing.js', '*/*');
  expect(res.status).toBe(404);
  expect(res.headers.get('Content-Type')).toContain('text/plain');
  expect(await res.text()).toBe('Not found');
});
