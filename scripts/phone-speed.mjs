// Phone speed, measured the same way for every build: Playwright with the installed Chrome,
// 390x844 at 2x as a phone, CPU 4x slower, 1.6 Mbps down / 750 kbps up / 150 ms, cold cache
// (a new browser context per load), N loads per page, medians.
//
// Per load: KB transferred (bytes as received, headers included), LCP (when the main photo or
// text is on screen), layout shift (CLS, largest 1 s / 5 s window), requests; FCP for diagnosis.
// A load ends when nothing has been in flight for 2 s. Local servers only, so both sides of a
// comparison get the same conditions: serve each build with scripts/serve-dist.mjs --api=stub,
// built with VITE_SUPABASE_URL=http://localhost:<its port> (made-up values; the stub answers the
// data reads), e.g. main in a scratch copy on 3100 and this branch on 3000:
//
//   PLAYWRIGHT=file:///…/playwright/index.mjs node scripts/phone-speed.mjs \
//     --targets=main=http://localhost:3100,branch=http://localhost:3000 \
//     --pages=home=/,gallery=/gallery,quote=/quote --runs=3 --out=speed.json [--detail]
//
// --bucket=http://localhost:3000 answers the stub's test jobs' photos (STUB_JOBS) from the stub;
// those answers skip the slow-line simulation, so only page weight is comparable then.
// --block=*.js is an experiment (what if the scripts didn't share the line), not a measurement.
import { readFileSync, writeFileSync } from 'node:fs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const pairs = (s) => s.split(',').filter(Boolean).map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]);
const targets = pairs(arg('targets', ''));
const pages = pairs(arg('pages', 'home=/'));
const runs = Number(arg('runs', '3'));
const out = arg('out', 'speed.json');
const detail = process.argv.includes('--detail');
// --bucket=<stub>: the test jobs' photos (on the real bucket's address) are answered by the stub. Such
// answers skip the slow-line simulation (so timings of pages that show them are not comparable);
// Chrome still counts their bytes.
const bucket = arg('bucket', '');
const SB = JSON.stringify(JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).headers).match(/https:\/\/[a-z0-9-]+\.supabase\.co/)?.[0];
const block = arg('block', '').split(',').filter(Boolean); // e.g. --block=*.js (an experiment, not a measurement)

if (!targets.length || targets.some(([, base]) => !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base))) {
  console.error('phone-speed compares local builds served the same way: give --targets=name=http://localhost:<port>,…');
  process.exit(2);
}
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

async function load(url) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent: UA,
  });
  let routedBytes = 0;
  let routed = 0;
  if (bucket) {
    await ctx.route(`${SB}/storage/v1/object/public/asr-gallery/v2/**`, async (route) => {
      const res = await fetch(`${bucket}/__stub-bucket${new URL(route.request().url()).pathname}`);
      const body = Buffer.from(await res.arrayBuffer());
      routedBytes += body.length;
      routed++;
      await route.fulfill({ status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'image/jpeg' }, body });
    });
  }
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: 1_600_000 / 8,
    uploadThroughput: 750_000 / 8,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  if (block.length) await cdp.send('Network.setBlockedURLs', { urls: block });

  const reqs = new Map();
  let requests = 0;
  let inflight = 0;
  let last = Date.now();
  cdp.on('Network.requestWillBeSent', (e) => {
    if (e.request.url.startsWith('data:')) return;
    requests++;
    last = Date.now();
    if (reqs.has(e.requestId)) return; // a redirect: same id, one more request
    inflight++;
    reqs.set(e.requestId, { url: e.request.url, type: e.type, bytes: 0 });
  });
  cdp.on('Network.responseReceived', (e) => {
    const r = reqs.get(e.requestId);
    if (r) Object.assign(r, { status: e.response.status, mime: e.response.mimeType });
  });
  cdp.on('Network.loadingFinished', (e) => {
    const r = reqs.get(e.requestId);
    if (!r || r.done) return;
    Object.assign(r, { bytes: e.encodedDataLength, done: true, end: Date.now() });
    inflight--;
    last = Date.now();
  });
  cdp.on('Network.loadingFailed', (e) => {
    const r = reqs.get(e.requestId);
    if (!r || r.done) return;
    Object.assign(r, { failed: e.errorText, done: true });
    inflight--;
    last = Date.now();
  });

  await page.addInitScript(() => {
    const p = (window.__perf = { lcp: 0, lcpEl: '', cls: 0, shifts: [] });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        p.lcp = e.startTime;
        const el = e.element;
        p.lcpEl = el
          ? `${el.tagName.toLowerCase()}${el.currentSrc ? ` ${el.currentSrc.split('/').pop()}` : ''}${!el.currentSrc && el.textContent ? ` "${el.textContent.trim().slice(0, 40)}"` : ''}`
          : e.url;
      }
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    let sess = 0;
    let first = 0;
    let prev = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (e.hadRecentInput) continue;
        if (sess && e.startTime - prev < 1000 && e.startTime - first < 5000) {
          sess += e.value;
          prev = e.startTime;
        } else {
          sess = e.value;
          first = prev = e.startTime;
        }
        p.cls = Math.max(p.cls, sess);
        p.shifts.push({
          value: Number(e.value.toFixed(4)),
          at: Math.round(e.startTime),
          what: (e.sources || [])
            .map((s) => (s.node ? `${s.node.nodeName.toLowerCase()}.${String(s.node.className || '').split(' ')[0]}` : '?'))
            .join(' '),
        });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });

  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'load', timeout: 180_000 });
  while (Date.now() - t0 < 120_000 && !(inflight <= 0 && Date.now() - last > 2000)) await page.waitForTimeout(100);
  const perf = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      ...window.__perf,
      fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
      load: nav?.loadEventEnd ?? null,
    };
  });
  await ctx.close();
  const list = [...reqs.values()];
  return {
    kb: list.reduce((n, r) => n + r.bytes, 0) / 1024, // Chrome counts the routed answers too
    routed,
    routedKb: Math.round(routedBytes / 1024),
    requests,
    lcp: perf.lcp,
    cls: perf.cls,
    fcp: perf.fcp,
    load: perf.load,
    lcpEl: perf.lcpEl,
    shifts: perf.shifts,
    failed: list.filter((r) => r.failed).map((r) => `${r.url} ${r.failed}`),
    list: list.map((r) => ({ url: r.url.replace(/^https?:\/\/[^/]+/, (h) => (h.includes('localhost') ? '' : h.replace(/[a-z0-9-]+\.supabase\.co/, 'SUPABASE'))), type: r.type, kb: Math.round(r.bytes / 102.4) / 10, status: r.status })),
  };
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

const results = {};
for (const [pname, path] of pages) {
  for (let i = 0; i < runs; i++) {
    for (const [tname, base] of targets) {
      // A page a build doesn't have (main has no job pages) is skipped by passing "-" as its path there.
      const key = `${tname}:${pname}`;
      const r = await load(base + path);
      (results[key] ??= []).push(r);
      console.log(`${key} run ${i + 1}: ${r.kb.toFixed(0)} KB, LCP ${(r.lcp / 1000).toFixed(2)} s, CLS ${r.cls.toFixed(3)}, ${r.requests} req, FCP ${(r.fcp / 1000).toFixed(2)} s ${r.failed.length ? `FAILED ${r.failed.join(' ')}` : ''}`);
    }
  }
}

const summary = {};
for (const [key, rs] of Object.entries(results)) {
  summary[key] = {
    kb: Math.round(median(rs.map((r) => r.kb))),
    lcp: Number((median(rs.map((r) => r.lcp)) / 1000).toFixed(2)),
    cls: Number(median(rs.map((r) => r.cls)).toFixed(3)),
    requests: median(rs.map((r) => r.requests)),
    fcp: Number((median(rs.map((r) => r.fcp)) / 1000).toFixed(2)),
    lcpEl: rs.map((r) => r.lcpEl),
  };
}
writeFileSync(out, JSON.stringify({ when: new Date().toISOString(), method: { viewport: '390x844@2x phone', cpu: '4x slower', network: '1.6 Mbps down, 750 kbps up, 150 ms', cache: 'cold (new context per load)', runs }, summary, results }, null, 1));
console.log('\nmedians:');
for (const [key, s] of Object.entries(summary)) console.log(key.padEnd(16), `${s.kb} KB`.padStart(8), `LCP ${s.lcp} s`.padStart(11), `CLS ${s.cls}`.padStart(10), `${s.requests} req`.padStart(8), `FCP ${s.fcp} s`, '|', s.lcpEl[0]);
if (detail) {
  for (const [key, rs] of Object.entries(results)) {
    const mid = rs.slice().sort((a, b) => a.kb - b.kb)[Math.floor(rs.length / 2)];
    console.log(`\n${key}: largest transfers`);
    for (const r of mid.list.slice().sort((a, b) => b.kb - a.kb).slice(0, 10)) console.log(`  ${String(r.kb).padStart(7)} KB  ${r.type}  ${r.url.slice(0, 110)}`);
    if (mid.shifts.length) console.log('  shifts:', JSON.stringify(mid.shifts.slice(0, 6)));
  }
}
await browser.close();
