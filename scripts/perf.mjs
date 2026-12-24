#!/usr/bin/env node
// Speed check for every page, on a simulated mid-range phone (slow 4G, 4x CPU).
// No dependencies: needs Node 22+, Google Chrome and openssl.
//
//   node scripts/perf.mjs                      measure the files in this folder
//   node scripts/perf.mjs --base https://cotraderapp.com     measure the live site
//   node scripts/perf.mjs index blog           only some pages
//   node scripts/perf.mjs --runs 5             more runs per page (default 3, median)
//   node scripts/perf.mjs --json out.json      also save the raw numbers
//   node scripts/perf.mjs --shots DIR          full-page screenshots (phone + desktop)
//
// Exits 1 if any page's main content (LCP) takes 2.5s or longer.
// Local mode serves the folder over HTTP/2 with brotli, like Vercel does.

import { spawn, execFileSync } from 'node:child_process';
import { createSecureServer } from 'node:http2';
import { readFileSync, writeFileSync, existsSync, statSync, readdirSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { brotliCompressSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join, extname, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TARGET_MS = 2500;
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  return args.splice(i, 2)[1];
};
const RUNS = Number(opt('--runs', 3));
const jsonOut = opt('--json');
const shots = opt('--shots');
let base = opt('--base');
const pages = args.length ? args : readdirSync(ROOT).filter(f => f.endsWith('.html')).map(f => f.slice(0, -5)).sort();

// Chrome DevTools "Slow 4G" preset.
const NETWORK = { offline: false, latency: 562.5, downloadThroughput: 180000, uploadThroughput: 84375 };
const PHONE = { width: 390, height: 844, deviceScaleFactor: 3, mobile: true };
const DESKTOP = { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false };

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

const tmp = mkdtempSync(join(tmpdir(), 'perf-'));

async function serve() {
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
    '-keyout', join(tmp, 'key.pem'), '-out', join(tmp, 'cert.pem')], { stdio: 'ignore' });
  const server = createSecureServer({ key: readFileSync(join(tmp, 'key.pem')), cert: readFileSync(join(tmp, 'cert.pem')) }, (req, res) => {
    let path = normalize(decodeURIComponent(req.url.split('?')[0]));
    if (path === '/_vercel/insights/script.js') {
      res.writeHead(200, { 'content-type': 'text/javascript' });
      return res.end('');
    }
    if (path === '/') path = '/index';
    let file = join(ROOT, path);
    if (!existsSync(file) || statSync(file).isDirectory()) file += '.html';
    if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end(); }
    const type = TYPES[extname(file)] || 'application/octet-stream';
    let body = readFileSync(file);
    const headers = { 'content-type': type, 'cache-control': 'public, max-age=0, must-revalidate' };
    if (/text|javascript|svg/.test(type)) { body = brotliCompressSync(body); headers['content-encoding'] = 'br'; }
    res.writeHead(200, headers);
    res.end(body);
  });
  await new Promise(r => server.listen(0, r));
  return server;
}

async function launchChrome() {
  const bin = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const proc = spawn(bin, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(tmp, 'profile')}`,
    '--ignore-certificate-errors', '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let log = '';
    proc.stderr.on('data', d => { log += d; const m = log.match(/DevTools listening on (ws:\S+)/); if (m) resolve(m[1]); });
    proc.on('exit', () => reject(new Error('Chrome exited:\n' + log)));
  });
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const waiting = new Map(), listeners = new Set();
  ws.onmessage = e => {
    const msg = JSON.parse(e.data);
    if (msg.id) {
      const { resolve, reject } = waiting.get(msg.id);
      waiting.delete(msg.id);
      msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    } else listeners.forEach(fn => fn(msg));
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  return { proc, send, listeners };
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// A fresh browser context per load, so every run starts with an empty cache.
async function withPage(chrome, viewport, fn) {
  const { browserContextId } = await chrome.send('Target.createBrowserContext');
  const { targetId } = await chrome.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await chrome.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (m, p) => chrome.send(m, p, sessionId);
  const requests = new Map();
  let inflight = 0, lastActivity = Date.now(), loaded = false;
  const listener = ({ method, params, sessionId: s }) => {
    if (s !== sessionId) return;
    if (method === 'Network.requestWillBeSent' && !params.request.url.startsWith('data:')) {
      if (!requests.has(params.requestId)) inflight++;
      requests.set(params.requestId, { url: params.request.url, bytes: 0 });
      lastActivity = Date.now();
    }
    if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') {
      const r = requests.get(params.requestId);
      if (r) { r.bytes = params.encodedDataLength || 0; inflight--; lastActivity = Date.now(); }
    }
    if (method === 'Page.loadEventFired') loaded = true;
  };
  chrome.listeners.add(listener);
  const settle = async (quiet = 1500, max = 60000) => {
    const start = Date.now();
    while (Date.now() - start < max && !(loaded && inflight <= 0 && Date.now() - lastActivity > quiet)) await sleep(100);
  };
  const evaluate = async expression =>
    (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
  try {
    await send('Page.enable');
    await send('Network.enable');
    await send('Emulation.setDeviceMetricsOverride', viewport);
    return await fn({ send, evaluate, settle, requests });
  } finally {
    chrome.listeners.delete(listener);
    await chrome.send('Target.disposeBrowserContext', { browserContextId });
  }
}

const OBSERVE = `
  window.__perf = { lcp: 0, lcpEl: '', cls: 0 };
  new PerformanceObserver(l => { for (const e of l.getEntries()) {
    __perf.lcp = e.startTime;
    const el = e.element;
    __perf.lcpEl = el ? el.tagName.toLowerCase() + (e.url ? ' ' + e.url.split('/').pop() : ' "' + el.textContent.trim().slice(0, 40) + '"') : '';
  } }).observe({ type: 'largest-contentful-paint', buffered: true });
  // CLS: largest burst of shifts (1s gap, 5s cap), as Core Web Vitals defines it.
  let sum = 0, first = 0, last = 0;
  new PerformanceObserver(l => { for (const e of l.getEntries()) {
    if (e.hadRecentInput) continue;
    if (e.startTime - last > 1000 || e.startTime - first > 5000) { sum = 0; first = e.startTime; }
    last = e.startTime; sum += e.value; __perf.cls = Math.max(__perf.cls, sum);
  } }).observe({ type: 'layout-shift', buffered: true });
`;

const SCROLL_ALL = `(async () => {
  for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) {
    scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 60));
  }
  scrollTo({ top: 0, behavior: 'instant' });
})()`;

const measure = (chrome, url) => withPage(chrome, PHONE, async ({ send, evaluate, settle, requests }) => {
  await send('Network.emulateNetworkConditions', NETWORK);
  await send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: OBSERVE });
  await send('Page.navigate', { url });
  await settle();
  const m = await evaluate(`({ ...__perf,
    fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0,
    load: performance.getEntriesByType('navigation')[0].loadEventEnd })`);
  const list = () => [...requests.values()];
  const total = () => list().reduce((n, r) => n + r.bytes, 0);
  const initialBytes = total();
  // Then scroll to the bottom to count what lazy loading brings in.
  await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await evaluate(SCROLL_ALL);
  await settle(800);
  const heaviest = list().sort((a, b) => b.bytes - a.bytes).slice(0, 3)
    .map(r => ({ file: new URL(r.url).pathname.split('/').pop() || '/', bytes: r.bytes }));
  return { ...m, initialBytes, fullBytes: total(), requests: requests.size, heaviest };
});

async function screenshot(chrome, url, viewport, file) {
  await withPage(chrome, viewport, async ({ send, evaluate, settle }) => {
    // Reduced motion shows .reveal blocks at once, so shots are comparable.
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await send('Page.navigate', { url });
    await settle(800);
    await evaluate(SCROLL_ALL);
    await settle(800);
    await evaluate(`Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode().catch(() => {}))]).then(() => 1)`);
    await sleep(400);
    const { cssContentSize: s } = await send('Page.getLayoutMetrics');
    const { data } = await send('Page.captureScreenshot', { captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: viewport.width, height: s.height, scale: 1 / viewport.deviceScaleFactor * Math.min(viewport.deviceScaleFactor, 2) } });
    writeFileSync(file, Buffer.from(data, 'base64'));
  });
}

const median = (runs, key) => [...runs].sort((a, b) => a[key] - b[key])[Math.floor(runs.length / 2)][key];
const kb = n => Math.round(n / 1024) + 'KB';

const server = base ? null : await serve();
base ??= `https://localhost:${server.address().port}`;
const chrome = await launchChrome();
const results = {};
let failed = 0;
try {
  console.log(`${base}  slow 4G, 4x CPU, ${PHONE.width}px, median of ${RUNS}\n`);
  if (!shots) console.log('page                     LCP    FCP   load    CLS  first  scrolled  main element / heaviest files');
  for (const page of pages) {
    const url = `${base}/${page === 'index' ? '' : page}`;
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await screenshot(chrome, url, PHONE, join(shots, `${page}-phone.png`));
      await screenshot(chrome, url, DESKTOP, join(shots, `${page}-desktop.png`));
      console.log('shot', page);
      continue;
    }
    const runs = [];
    for (let i = 0; i < RUNS; i++) runs.push(await measure(chrome, url));
    const r = { ...runs[0] };
    for (const k of ['lcp', 'fcp', 'load', 'cls', 'initialBytes', 'fullBytes']) r[k] = median(runs, k);
    r.lcpEl = runs.find(x => x.lcp === r.lcp).lcpEl;
    results[page] = r;
    const ok = r.lcp > 0 && r.lcp < TARGET_MS;
    if (!ok) failed++;
    const s = ms => (ms / 1000).toFixed(2).padStart(5) + 's';
    console.log(`${page.padEnd(22)}${s(r.lcp)}${ok ? ' ' : '!'}${s(r.fcp)}${s(r.load)}  ${r.cls.toFixed(3)} ${kb(r.initialBytes).padStart(6)} ${kb(r.fullBytes).padStart(8)}  ${r.lcpEl}`);
    console.log(' '.repeat(26) + r.heaviest.map(h => `${h.file} ${kb(h.bytes)}`).join(', '));
  }
  if (jsonOut) writeFileSync(jsonOut, JSON.stringify(results, null, 1));
  if (!shots) console.log(`\n${failed ? failed + ' page(s) over' : 'All pages under'} ${TARGET_MS / 1000}s`);
} finally {
  chrome.proc.kill();
  server?.close();
  await sleep(500);
  rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
}
process.exit(failed ? 1 : 0);
