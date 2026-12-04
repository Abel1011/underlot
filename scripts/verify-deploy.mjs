// Checks a deployed copy of the site: every page, the data files, one sheet image and one crop.
// Usage: node scripts/verify-deploy.mjs <url>
// Prints status, content-type, content-encoding, cache-control, the CSP header and transferred bytes.
// Exits 1 on any status other than 200 or a missing header. Header checks are skipped on localhost.

const base = (process.argv[2] ?? '').replace(/\/+$/, '');
if (!base) {
  console.error('Usage: node scripts/verify-deploy.mjs <url>');
  process.exit(2);
}
const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(base);

const PATHS = [
  '/',
  '/viewer.html',
  '/report.html',
  '/verify.html',
  '/data/cities.json',
  '/data/new-orleans/lots.json',
  '/data/williams/lots.json',
  '/data/new-orleans/sheets/c11s_1951_web.jpg',
  '/data/new-orleans/crops/c01n-1951-51.jpg',
];
const REQUIRED = ['x-content-type-options', 'referrer-policy', 'permissions-policy'];
const CSP = ['content-security-policy', 'content-security-policy-report-only'];

let failed = 0;
for (const path of PATHS) {
  const res = await fetch(base + path, { headers: { 'Accept-Encoding': 'br, gzip' } });
  const bytes = (await res.arrayBuffer()).byteLength;
  const h = (k) => res.headers.get(k) ?? '-';
  const csp = CSP.find((k) => res.headers.has(k)) ?? '-';
  const problems = [];
  if (res.status !== 200) problems.push(`status ${res.status}`);
  if (!local) {
    for (const k of REQUIRED) if (!res.headers.has(k)) problems.push(`no ${k}`);
    if (csp === '-') problems.push('no CSP header');
    if (path.endsWith('.json') && h('content-encoding') === '-') problems.push('JSON not compressed');
  }
  if (problems.length) failed++;
  console.log(
    [path, res.status, h('content-type'), `enc=${h('content-encoding')}`, `cache=${h('cache-control')}`, csp, `${bytes} B decoded`, `length=${h('content-length')}`]
      .join(' | ') + (problems.length ? `  FAIL: ${problems.join(', ')}` : ''),
  );
}
if (local) console.log('Header checks skipped on localhost.');
console.log(failed ? `${failed} of ${PATHS.length} failed` : `all ${PATHS.length} passed`);
process.exit(failed ? 1 : 0);
