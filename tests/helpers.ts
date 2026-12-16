export const SITE = "https://allsurfacefix.com";

let ipCounter = 0;
/** Unique IP per test so the in-memory rate limiter never interferes. */
export function freshIp(): string {
  ipCounter += 1;
  return `203.0.113.${ipCounter}`;
}

export function makeRequest(
  path: string,
  opts: {
    method?: string;
    body?: unknown;
    rawBody?: string;
    origin?: string | null;
    url?: string;
    contentType?: string | null;
    ip?: string | null;
    headers?: Record<string, string>;
  } = {}
): Request {
  const headers = new Headers(opts.headers);
  if (opts.contentType !== null) headers.set("content-type", opts.contentType ?? "application/json");
  if (opts.origin !== null) headers.set("origin", opts.origin ?? SITE);
  if (opts.ip !== null) headers.set("cf-connecting-ip", opts.ip ?? freshIp());
  const method = opts.method ?? "POST";
  const raw = opts.rawBody ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body));
  return new Request(opts.url ?? `${SITE}${path}`, {
    method,
    headers,
    body: method === "GET" || method === "HEAD" ? undefined : raw,
  });
}

export interface FetchCall {
  url: string;
  init: RequestInit;
}

/** Replaces global fetch; returns the recorded calls and a restore function. */
export function stubFetch(status = 200): { calls: FetchCall[]; restore: () => void } {
  const original = globalThis.fetch;
  const calls: FetchCall[] = [];
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response("{}", { status });
  }) as typeof fetch;
  return { calls, restore: () => void (globalThis.fetch = original) };
}

export const validQuote = {
  name: "Pat Example",
  phone: "(555) 123-4567",
  email: "pat@example.com",
  serviceType: "Bathtub",
  location: "Johnson City",
  description: "Tub needs refinishing.",
  preferredContactMethod: "email",
  _gotcha: "",
  _elapsed: 9000,
};

export const validReview = {
  customer_name: "Pat Example",
  rating: 5,
  text: "Great work on our tub.",
  email: "pat@example.com",
  project_type: "Bathtub",
  _gotcha: "",
  _elapsed: 9000,
};
