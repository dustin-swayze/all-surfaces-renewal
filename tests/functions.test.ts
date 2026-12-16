import { afterEach, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { onRequest as quote } from "../functions/api/submit-quote.ts";
import { onRequest as review } from "../functions/api/submit-review.ts";
import { freshIp, makeRequest, stubFetch, validQuote, validReview } from "./helpers.ts";

const KEY = "test-ingest-key";
const FORMSPREE = "https://formspree.example/f/test";
const env = { INGEST_API_KEY: KEY, FORMSPREE_ENDPOINT: FORMSPREE };

type Handler = typeof quote;
const cases: [string, string, Handler, object][] = [
  ["submit-quote", "/api/submit-quote", quote, validQuote],
  ["submit-review", "/api/submit-review", review, validReview],
];

let stub: ReturnType<typeof stubFetch>;
beforeEach(() => {
  stub = stubFetch();
});
afterEach(() => stub.restore());

const call = (h: Handler, req: Request, e: object = env) => h({ request: req, env: e });

for (const [label, path, handler, valid] of cases) {
  describe(label, () => {
    test("405 with Allow header for non-POST", async () => {
      const res = await call(handler, makeRequest(path, { method: "GET" }));
      assert.equal(res.status, 405);
      assert.equal(res.headers.get("allow"), "POST");
      assert.deepEqual(await res.json(), { error: "Method not allowed" });
      assert.equal(res.headers.get("cache-control"), "no-store");
    });

    test("415 for wrong content type", async () => {
      const res = await call(handler, makeRequest(path, { contentType: "text/plain", body: valid }));
      assert.equal(res.status, 415);
      assert.deepEqual(await res.json(), { error: "Expected application/json" });
    });

    test("413 when content-length is too large", async () => {
      const res = await call(
        handler,
        makeRequest(path, { body: valid, headers: { "content-length": "20000" } })
      );
      assert.equal(res.status, 413);
      assert.deepEqual(await res.json(), { error: "Request too large" });
    });

    test("413 when the real body is too large (no content-length)", async () => {
      const big = JSON.stringify({ ...valid, pad: "x".repeat(17000) });
      const res = await call(handler, makeRequest(path, { rawBody: big }));
      assert.equal(res.status, 413);
    });

    test("403 for foreign or missing origin", async () => {
      for (const origin of ["https://evil.example", "http://allsurfacefix.com", null]) {
        const res = await call(handler, makeRequest(path, { origin, body: valid }));
        assert.equal(res.status, 403, String(origin));
        assert.deepEqual(await res.json(), { error: "Forbidden" });
      }
      assert.equal(stub.calls.length, 0);
    });

    test("apex, www and same-origin preview origins are accepted", async () => {
      const previewOrigin = "https://abc123.all-surfaces.pages.dev";
      const origins: [string, string | undefined][] = [
        ["https://allsurfacefix.com", undefined],
        ["https://www.allsurfacefix.com", undefined],
        [previewOrigin, previewOrigin + path],
      ];
      for (const [origin, url] of origins) {
        const res = await call(handler, makeRequest(path, { origin, url, body: valid }));
        assert.equal(res.status, 200, origin);
      }
    });

    test("a preview origin cannot post to a different host", async () => {
      const res = await call(
        handler,
        makeRequest(path, {
          origin: "https://other.pages.dev",
          url: "https://abc123.pages.dev" + path,
          body: valid,
        })
      );
      assert.equal(res.status, 403);
    });

    test("localhost origin is refused", async () => {
      const res = await call(handler, makeRequest(path, { origin: "http://localhost:5173", body: valid }));
      assert.equal(res.status, 403);
    });

    test("400 for invalid JSON and non-object bodies", async () => {
      let res = await call(handler, makeRequest(path, { rawBody: "{nope" }));
      assert.equal(res.status, 400);
      assert.deepEqual(await res.json(), { error: "Invalid JSON" });
      for (const raw of ["[1]", "null", '"s"']) {
        res = await call(handler, makeRequest(path, { rawBody: raw }));
        assert.equal(res.status, 400, raw);
        assert.deepEqual(await res.json(), { error: "Invalid request body" });
      }
    });

    test("honeypot and too-fast submissions succeed silently with no outbound calls", async () => {
      for (const extra of [{ _gotcha: "http://spam" }, { _elapsed: 100 }, { _gotcha: 5 }]) {
        const res = await call(handler, makeRequest(path, { body: { ...valid, ...extra } }));
        assert.equal(res.status, 200);
        assert.deepEqual(await res.json(), { success: true });
      }
      assert.equal(stub.calls.length, 0);
    });

    test("429 with Retry-After after the limit", async () => {
      const ip = freshIp();
      let last!: Response;
      for (let i = 0; i < 6; i++) {
        last = await call(handler, makeRequest(path, { ip, body: { ...valid, _gotcha: "x" } }));
        if (last.status === 429) break;
      }
      assert.equal(last.status, 429);
      assert.ok(Number(last.headers.get("retry-after")) > 0);
      assert.deepEqual(await last.json(), {
        error: "Too many requests. Please try again later or give us a call.",
      });
    });

    test("responses carry the API security headers", async () => {
      const res = await call(handler, makeRequest(path, { body: valid }));
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.equal(res.headers.get("content-security-policy"), "default-src 'none'; frame-ancestors 'none'");
      assert.match(res.headers.get("content-type") ?? "", /^application\/json/);
    });
  });
}

describe("submit-quote specifics", () => {
  test("validation error messages", async () => {
    const bad: [object, string][] = [
      [{ name: "" }, "Name is required."],
      [{ phone: "abc" }, "Phone number looks invalid."],
      [{ email: "nope" }, "Email address looks invalid."],
      [{ preferredContactMethod: "pigeon" }, "Preferred contact method is invalid."],
    ];
    for (const [patch, message] of bad) {
      const res = await call(quote, makeRequest("/api/submit-quote", { body: { ...validQuote, ...patch } }));
      assert.equal(res.status, 400);
      assert.deepEqual(await res.json(), { error: message });
    }
    assert.equal(stub.calls.length, 0);
  });

  test("success calls ingest and Formspree with the expected payloads", async () => {
    const res = await call(quote, makeRequest("/api/submit-quote", { body: validQuote }));
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.deepEqual(JSON.parse(text), { success: true });
    assert.ok(!text.includes(KEY));
    assert.equal(stub.calls.length, 2);

    const ingest = stub.calls.find((c) => c.url.startsWith("https://dswayze.dev/"))!;
    assert.equal(
      ingest.url,
      `https://dswayze.dev/api/leads/ingest?source=allsurfacefix.com&key=${KEY}`
    );
    assert.equal(ingest.init.method, "POST");
    assert.deepEqual(ingest.init.headers, {
      "Content-Type": "application/json",
      "X-Ingest-Key": KEY,
    });
    assert.deepEqual(JSON.parse(String(ingest.init.body)), {
      name: "Pat Example",
      phone: "(555) 123-4567",
      email: "pat@example.com",
      message:
        "Service: Bathtub\nLocation: Johnson City\nPreferred contact: email\n\nTub needs refinishing.",
    });

    const fs = stub.calls.find((c) => c.url === FORMSPREE)!;
    assert.deepEqual(fs.init.headers, { "Content-Type": "application/json", Accept: "application/json" });
    assert.deepEqual(JSON.parse(String(fs.init.body)), {
      name: "Pat Example",
      phone: "(555) 123-4567",
      email: "pat@example.com",
      serviceType: "Bathtub",
      location: "Johnson City",
      description: "Tub needs refinishing.",
      preferredContactMethod: "email",
      _subject: "New quote request from Pat Example ((555) 123-4567)",
      _replyto: "pat@example.com",
    });
    // The ingest key must never be forwarded to Formspree.
    assert.ok(!JSON.stringify(fs).includes(KEY));
  });

  test("missing INGEST_API_KEY skips ingest but still emails and succeeds", async () => {
    const res = await call(quote, makeRequest("/api/submit-quote", { body: validQuote }), {
      FORMSPREE_ENDPOINT: FORMSPREE,
    });
    assert.equal(res.status, 200);
    assert.deepEqual(stub.calls.map((c) => c.url), [FORMSPREE]);
  });

  test("missing FORMSPREE_ENDPOINT skips email but still ingests and succeeds", async () => {
    const res = await call(quote, makeRequest("/api/submit-quote", { body: validQuote }), {
      INGEST_API_KEY: KEY,
    });
    assert.equal(res.status, 200);
    assert.equal(stub.calls.length, 1);
    assert.ok(stub.calls[0].url.startsWith("https://dswayze.dev/api/leads/ingest"));
  });

  test("both missing: still 200, no outbound calls", async () => {
    const res = await call(quote, makeRequest("/api/submit-quote", { body: validQuote }), {});
    assert.equal(res.status, 200);
    assert.equal(stub.calls.length, 0);
  });

  test("outbound failure still returns success", async () => {
    stub.restore();
    stub = stubFetch(500);
    const res = await call(quote, makeRequest("/api/submit-quote", { body: validQuote }));
    assert.equal(res.status, 200);
  });
});

describe("submit-review specifics", () => {
  test("validation error messages", async () => {
    const bad: [object, string][] = [
      [{ rating: 9 }, "Rating must be between 1 and 5."],
      [{ text: "short" }, "Review text must be 10–2000 characters."],
      [{ customer_name: "" }, "Name is required."],
      [{ project_type: "Boat" }, "Project type is invalid."],
    ];
    for (const [patch, message] of bad) {
      const res = await call(review, makeRequest("/api/submit-review", { body: { ...validReview, ...patch } }));
      assert.equal(res.status, 400);
      assert.deepEqual(await res.json(), { error: message });
    }
  });

  test("success posts to the review ingest endpoint with the client IP", async () => {
    const ip = freshIp();
    const res = await call(review, makeRequest("/api/submit-review", { ip, body: validReview }));
    assert.equal(res.status, 200);
    assert.equal(stub.calls.length, 1);
    const c = stub.calls[0];
    assert.equal(c.url, `https://dswayze.dev/api/reviews/ingest?source=allsurfacefix.com&key=${KEY}`);
    assert.deepEqual(c.init.headers, { "Content-Type": "application/json", "X-Ingest-Key": KEY });
    assert.deepEqual(JSON.parse(String(c.init.body)), {
      customer_name: "Pat Example",
      rating: 5,
      text: "Great work on our tub.",
      email: "pat@example.com",
      project_type: "Bathtub",
      submitter_ip: ip,
      source: "Website",
      site: "allsurfacefix.com",
    });
  });

  test("missing CF-Connecting-IP sends submitter_ip null", async () => {
    await call(review, makeRequest("/api/submit-review", { ip: null, body: validReview }));
    assert.equal(JSON.parse(String(stub.calls[0].init.body)).submitter_ip, null);
  });

  test("missing INGEST_API_KEY returns success with no outbound call", async () => {
    const res = await call(review, makeRequest("/api/submit-review", { body: validReview }), {});
    assert.equal(res.status, 200);
    assert.equal(stub.calls.length, 0);
  });
});
