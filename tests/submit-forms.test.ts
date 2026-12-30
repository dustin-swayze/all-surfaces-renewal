// node --test "tests/**/*.test.ts"
// The two form handlers, with every outbound call answered from memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// The handlers import './_lib/<name>.js', the name the deployed function uses; here the .ts file answers.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/^\.\/_lib\/[\w-]+\.js$/.test(specifier) && context.parentURL?.includes('/api/')) {
      return nextResolve(specifier.replace(/\.js$/, '.ts'), context);
    }
    return nextResolve(specifier, context);
  },
});

const { default: submitQuote } = await import('../api/submit-quote.ts');
const { default: submitReview } = await import('../api/submit-review.ts');

const INGEST = 'https://dswayze.dev/';
const PHOTOS = 'https://www.dswayze.dev/api/leads/photos';
const FORMSPREE = 'https://formspree.test/f/abc';

const QUOTE = {
  name: 'Pat Example',
  phone: '423-555-0100',
  serviceType: 'Bathtub',
  description: 'Chipped tub.',
};
const REVIEW = { customer_name: 'Pat E.', rating: 5, text: 'Looks brand new, thank you.' };

/** How an outbound call ends: a status, or a network failure. */
type Outcome = number | 'throws';

let visitor = 0;

/** Runs a handler with the given env and answers, then puts everything back. */
async function post(
  handler: typeof submitQuote,
  body: object,
  answer: (url: string) => Outcome,
  env: Record<string, string | undefined> = {},
) {
  const vars: Record<string, string | undefined> = {
    INGEST_API_KEY: 'test-only-key',
    FORMSPREE_ENDPOINT: FORMSPREE,
    QUOTE_PHOTOS_DELIVERY: undefined,
    VITE_QUOTE_PHOTOS: undefined,
    ...env,
  };
  const set = (values: Record<string, string | undefined>) => {
    for (const [k, v] of Object.entries(values)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };
  const before = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
  const saved = { fetch: globalThis.fetch, error: console.error, warn: console.warn };
  const calls: { url: string; body: string }[] = [];
  const out: { status: number; json: Record<string, unknown> } = { status: 0, json: {} };
  const res = {
    setHeader() {},
    status(code: number) {
      out.status = code;
      return res;
    },
    json(value: Record<string, unknown>) {
      out.json = value;
      return res;
    },
  };
  // A new address each time, so the handlers' rate limit never joins two tests.
  const req = {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://allsurfacefix.com', 'x-real-ip': `test-${++visitor}` },
    body,
  };
  set(vars);
  console.error = console.warn = () => {};
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, body: String(init?.body) });
    const outcome = answer(url);
    if (outcome === 'throws') throw new TypeError('network down');
    const page = 'https://www.dswayze.dev/lead-photos/abc123';
    return new Response(JSON.stringify({ success: true, saved: 1, url: page }), { status: outcome });
  }) as typeof fetch;
  try {
    await handler(req as never, res as never);
  } finally {
    set(before);
    globalThis.fetch = saved.fetch;
    console.error = saved.error;
    console.warn = saved.warn;
  }
  return { ...out, calls };
}

test('a quote that no route accepts is a 502', async () => {
  const failed = { error: "Your request didn't reach us." };
  for (const outcome of [500, 429, 'throws'] as const) {
    const res = await post(submitQuote, QUOTE, () => outcome);
    assert.equal(res.status, 502);
    assert.deepEqual(res.json, failed);
  }
  const unset = await post(submitQuote, QUOTE, () => 200, { INGEST_API_KEY: undefined, FORMSPREE_ENDPOINT: undefined });
  assert.equal(unset.status, 502);
  assert.equal(unset.calls.length, 0);
});

test('a quote that one route accepts is still a success', async () => {
  for (const works of [INGEST, FORMSPREE]) {
    const res = await post(submitQuote, QUOTE, (url) => (url.startsWith(works) ? 200 : 500));
    assert.equal(res.status, 200);
    assert.deepEqual(res.json, { success: true, photos: 'none' });
  }
});

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]).toString('base64');
const WITH_PHOTO = { ...QUOTE, photos: [{ data: jpeg }] };

test('photos are ignored when the photo switch is off', async () => {
  for (const delivery of [undefined, 'formspree']) {
    for (const value of [undefined, '', 'off']) {
      const res = await post(submitQuote, WITH_PHOTO, () => 200, {
        VITE_QUOTE_PHOTOS: value,
        QUOTE_PHOTOS_DELIVERY: delivery,
      });
      assert.equal(res.status, 200);
      assert.deepEqual(res.json, { success: true, photos: 'none' });
      assert.equal(res.calls.length, 2);
      assert.ok(res.calls.every((c) => !c.url.startsWith(PHOTOS) && !/photo/i.test(c.body)));
    }
  }
});

test('photos are passed on when the photo switch is on', async () => {
  const res = await post(submitQuote, WITH_PHOTO, () => 200, { VITE_QUOTE_PHOTOS: 'on' });
  assert.deepEqual(res.json, { success: true, photos: 'sent' });
  assert.equal(res.calls.length, 3);
  assert.ok(res.calls[0].url.startsWith(PHOTOS));
  assert.ok(res.calls[0].body.includes(jpeg));
});

test('a saved review is a success', async () => {
  const res = await post(submitReview, REVIEW, () => 200);
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { success: true });
});

test('a review the endpoint turns away as too many is a 429 in plain words', async () => {
  const res = await post(submitReview, REVIEW, () => 429);
  assert.equal(res.status, 429);
  assert.deepEqual(res.json, {
    error: 'Too many reviews were sent from this connection just now. Please wait a few minutes.',
  });
});

test('a review that is not saved is a 502', async () => {
  const failed = { error: "Your review didn't reach us." };
  for (const outcome of [401, 500, 'throws'] as const) {
    const res = await post(submitReview, REVIEW, () => outcome);
    assert.equal(res.status, 502);
    assert.deepEqual(res.json, failed);
  }
  const unset = await post(submitReview, REVIEW, () => 200, { INGEST_API_KEY: undefined });
  assert.equal(unset.status, 502);
  assert.equal(unset.calls.length, 0);
});
