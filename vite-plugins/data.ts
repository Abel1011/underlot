// Serves data/ at /data/ in dev and preview, and copies the allowlist into dist/data/ on build.
// Full crops (sheets/<block>_<year>.jpg) come from assets/<city>/sheets/ (approved deviation 4).
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

const FULL_CROP = /^([a-z0-9-]+)\/sheets\/([a-z0-9]+_\d{4})\.jpg$/;
const ALLOW = [
  /^cities\.json$/,
  /^[a-z0-9-]+\/(lots|coverage|verification|pipeline_check)\.json$/,
  /^[a-z0-9-]+\/verification\/.+/,
  /^[a-z0-9-]+\/sheets\/.+/,
  /^[a-z0-9-]+\/crops\/.+/,
];

const TYPES: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

function resolveFile(root: string, rel: string): string | null {
  if (rel.includes('..')) return null;
  const crop = FULL_CROP.exec(rel);
  if (crop) {
    const p = path.join(root, 'assets', crop[1], 'sheets', `${crop[2]}.jpg`);
    return fs.existsSync(p) ? p : null;
  }
  if (!ALLOW.some((re) => re.test(rel))) return null;
  const p = path.join(root, 'data', rel);
  return fs.existsSync(p) && fs.statSync(p).isFile() ? p : null;
}

function walk(dir: string, base = ''): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...walk(path.join(dir, e.name), rel));
    else out.push(rel);
  }
  return out;
}

export default function dataPlugin(): Plugin {
  // The project root as Vite resolves it, so the plugin works from any working directory.
  let root = process.cwd();
  const handler = (req: any, res: any, next: any) => {
    const url = (req.url || '').split('?')[0];
    if (!url.startsWith('/data/')) return next();
    const file = resolveFile(root, decodeURIComponent(url.slice('/data/'.length)));
    if (!file) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    fs.createReadStream(file).pipe(res);
  };
  return {
    name: 'underlot-data',
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      // Only used if dist/data is missing; dist/data takes precedence through static serving.
      server.middlewares.use(handler);
    },
    closeBundle() {
      const out = path.join(root, 'dist', 'data');
      fs.rmSync(out, { recursive: true, force: true });
      const copy = (src: string, rel: string) => {
        const dst = path.join(out, rel);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
      };
      const dataDir = path.join(root, 'data');
      for (const rel of walk(dataDir)) {
        if (ALLOW.some((re) => re.test(rel))) copy(path.join(dataDir, rel), rel);
      }
      const assetsDir = path.join(root, 'assets');
      for (const city of fs.readdirSync(assetsDir)) {
        const sheets = path.join(assetsDir, city, 'sheets');
        if (!fs.existsSync(sheets)) continue;
        for (const f of fs.readdirSync(sheets)) {
          if (/^[a-z0-9]+_\d{4}\.jpg$/.test(f)) copy(path.join(sheets, f), `${city}/sheets/${f}`);
        }
      }
    },
  };
}
