import assert from 'node:assert/strict';
import { test } from 'node:test';

// Runs the real route functions against a stand-in for Sign-Speak and looks for request content in everything they log.
Object.assign(process.env, { SIGN_SPEAK_API_KEY: 'KEY-VALUE', TOKEN_SECRET: 'test' });
const logs: string[] = [];
for (const k of ['log', 'info', 'warn', 'error', 'debug'] as const) console[k] = (...a: unknown[]) => { logs.push(a.map((x) => (x instanceof Error ? `${x.name} ${x.message} ${x.stack}` : typeof x === 'string' ? x : JSON.stringify(x))).join(' ')); };
type Answer = { status: number; body?: unknown; location?: string };
let answer: (path: string) => Answer | Error = () => ({ status: 500 });
globalThis.fetch = (async (url: string) => {
  const a = answer(new URL(url).pathname.replace('/v1', ''));
  if (a instanceof Error) throw a;
  return new Response(typeof a.body === 'string' ? a.body : JSON.stringify(a.body ?? {}), { status: a.status, headers: a.location ? { location: a.location } : {} });
}) as typeof fetch;
const lib: any = await import('../server/lib.js' as string);
const route = async (name: string) => (await import(`../api/${name}.js`)).POST as (r: Request) => Promise<Response>;
const send = async (name: string, body: string) => (await route(name))(new Request('https://a.test/api/' + name, { method: 'POST', body, headers: { origin: 'https://a.test', host: 'a.test' } }));
const usage: Answer = { status: 200, body: { data: [] } };
const failure = (status: number, code: string, param?: string): Answer => ({ status, body: { error: { code, param, message: 'SPOKEN-WORDS KEY-VALUE' } } });

test('a used-up key budget reads as the credit limit, not as a passing error', async () => {
  answer = (p) => (p.startsWith('/usage') ? usage : failure(429, 'quota_exceeded', 'key_credits'));
  const r = await send('session', '{"mode":"timed"}');
  assert.deepEqual(await r.json(), { error: 'account_limit' });
  assert.deepEqual(await (await send('call', JSON.stringify({ ticket: lib.seal({ kind: 'open', secret: 'SECRET' }, 60), sdp: 'SDP-TEXT' }))).json(), { error: 'account_limit' });
});
test('no log line and no error answer holds the key, a client secret, or anything a visitor sent', async () => {
  const call = lib.seal({ kind: 'call', id: 'c1' }, 60), ticket = lib.seal({ kind: 'open', secret: 'CLIENT-SECRET' }, 60);
  const requests = [['voice', 'SPOKEN-WORDS not json'], ['voice', JSON.stringify({ call, text: 'SPOKEN-WORDS' })], ['call', JSON.stringify({ ticket, sdp: 'SDP-TEXT' })], ['session', '{"mode":"timed"}'], ['session', '{"mode":"SPOKEN-WORDS"}'], ['hangup', JSON.stringify({ call })], ['hangup', '"SPOKEN-WORDS"'], ['voice', 'null']];
  const answers: (Answer | Error)[] = [failure(500, 'KEY-VALUE'), failure(400, 'SPOKEN-WORDS'), failure(503, 'overloaded'), { status: 502, body: '<html>SDP-TEXT CLIENT-SECRET' }, new TypeError('fetch failed SPOKEN-WORDS KEY-VALUE')];
  let bodies = '';
  for (const a of answers) for (const [name, body] of requests) { answer = (p) => (p.startsWith('/usage') ? usage : a); bodies += await (await send(name, body)).text(); }
  assert.ok(logs.length >= answers.length, 'failures are logged');
  assert.doesNotMatch(logs.join('\n') + bodies, /KEY-VALUE|CLIENT-SECRET|SPOKEN-WORDS|SDP-TEXT/);
});

test('hanging up accepts a beacon from this site, also the one Firefox sends without its origin, and nothing else does', async () => {
  answer = () => ({ status: 200 });
  const ask = async (name: string, headers: Record<string, string>) => (await route(name))(new Request('https://a.test/api/' + name, { method: 'POST', body: JSON.stringify({ call: lib.seal({ kind: 'call', id: 'c1' }, 60) }), headers: { host: 'a.test', ...headers } }));
  const passes = async (h: Record<string, string>) => { const r = await ask('hangup', h); assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ended: true }); };
  const refused = async (h: Record<string, string>, name = 'hangup') => { const r = await ask(name, h); assert.equal(r.status, 403); assert.deepEqual(await r.json(), { error: 'wrong_site' }); };
  await passes({ origin: 'https://a.test', 'sec-fetch-site': 'same-origin' }); // Chrome
  await passes({ origin: 'null', 'sec-fetch-site': 'same-origin' }); // Firefox
  await refused({ origin: 'null', 'sec-fetch-site': 'cross-site' });
  await refused({ origin: 'null' });
  await refused({ origin: 'https://b.test', 'sec-fetch-site': 'cross-site' });
  await refused({ origin: 'https://b.test', 'sec-fetch-site': 'same-origin' });
  for (const name of ['session', 'call', 'voice']) await refused({ origin: 'null', 'sec-fetch-site': 'same-origin' }, name);
});
test('a dropped connection points to the record only when there is one', async () => {
  const { problemOf } = await import('../src/copy.ts');
  assert.match(problemOf('connection_lost', true).text, /in the record below/);
  assert.doesNotMatch(problemOf('connection_lost', false).text, /below/);
  assert.equal(problemOf('unknown', false).title, 'Sign-Speak returned an error');
});
