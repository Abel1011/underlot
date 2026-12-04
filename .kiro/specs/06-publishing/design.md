# Design: publishing on Netlify

## Approach

Deploy the prebuilt `dist/` with the Netlify CLI. The repository has no remote, so a Git-based Netlify build is not possible, and the CLI's `deploy --dir dist` is the CLI-first path of the Netlify guidance. `netlify.toml` still holds the build settings and the headers, so the same file works if the user later connects a repository.

Flow: gate → build → draft deploy → verify → closing audit and QA on the draft → user approval → production deploy → smoke test.

## `netlify.toml`

```toml
[build]
  command = "npm run build"
  publish = "dist"

[build.environment]
  NODE_VERSION = "<the local major version>"

[[headers]]
  for = "/*"
  [headers.values]
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "camera=(), microphone=(), geolocation=()"
    Content-Security-Policy-Report-Only = "<policy below>"

[[headers]]
  for = "/assets/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

[[headers]]
  for = "/data/*.json"
  [headers.values]
    Cache-Control = "public, max-age=0, must-revalidate"

[[headers]]
  for = "/data/*/sheets/*"
  [headers.values]
    Cache-Control = "public, max-age=3600"

[[headers]]
  for = "/data/*/crops/*"
  [headers.values]
    Cache-Control = "public, max-age=3600"
```

The patterns above are the starting point. Check against the Netlify header syntax in the current documentation (context7 or the Netlify docs) before writing the file, since glob support in `for` differs from a shell glob. A header check in the verify step confirms every rule on a real response.

**Policy (starting point).**
`default-src 'self'; img-src 'self' data: blob: https://tile.openstreetmap.org; connect-src 'self' https://nominatim.openstreetmap.org; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; worker-src 'self' blob:; frame-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'`

Why `'unsafe-inline'` for styles: Leaflet and the card write inline `style` attributes. Fonts are self-hosted, so no font service appears in the policy. The three.js ground texture reads OSM tiles as images with CORS, so `img-src` already covers them, and the tile server sends the CORS header the texture needs. A violation found on the draft changes the policy, not the app, unless the app is loading something it should not.

## Decisions

| Point | Decision | Why |
|---|---|---|
| CLI version | `netlify-cli` pinned as a dev dependency and run with `npx netlify`. | No global install, and the version is in the repository. |
| Site creation | Ask the user for the site name and team, then `netlify sites:create --name <name>` or `netlify link --name <name>` for an existing one. Never `netlify init`. | No Git remote. |
| Draft first | The first deploy is a draft even for a new site. | The Netlify guidance deploys a new site to production straight away. The brief's app needs a private run before it is public. |
| Cache of data images | 1 hour. | File names are not hashed and the data can be rebuilt. A long cache would show stale sheets after a rebuild. |
| CSP rollout | Report-only first, enforcing after a clean draft. | A wrong policy would break the map or the fonts silently. |
| Secrets | None in the repository. The CLI keeps the login in the user's profile and `.netlify/state.json` holds the site ID (ignored). | Section "Security" of the working rules. |
| Rollback | Re-publish the previous deploy from Netlify (UI or CLI) after the user's yes. | Deploys are immutable, so a rollback is a re-publish. |

## Verification script

`scripts/verify-deploy.mjs <url>` (Node, no dependencies) requests each page, `/data/cities.json`, both `lots.json`, one image and one crop. It prints status, `content-type`, `content-encoding`, `cache-control`, the CSP header name and transferred bytes, and exits 1 on any status other than 200 or any missing header. Playwright runs the e2e set against the same URL through `E2E_BASE_URL`; when it is set the config skips `webServer`. Routing of external services stays on, so these runs verify the site and its headers, not the live services.

The real-service check is the `qa-judge` run on the draft URL. It uses the real tiles, fonts and Nominatim like a person, and a CSP violation shows up in its console findings.

## Sizes

The first thing the task measures is the size of `dist/`. The sheet images dominate. If the total is a problem for Netlify (deploy time, bandwidth of the plan) or for a phone (3D loading full crops), report the numbers and the options to the user: re-encode the full crops at a lower JPEG quality, load the 3D textures at half size, or leave as is. Do not change the images without the user's yes, because the brief specifies the full crop for the 3D viewer.

## Risks

- **Bandwidth.** One 3D session loads a few full crops of 1.5 to 3.5 MB. Many visitors on a free plan may use up the bandwidth. Report it, do not guess.
- **CSP breaks something.** The report-only step is the guard.
- **Stale cache.** JSON is revalidated on every request. Images can be 1 hour old after a rebuild.
- **Nominatim and tiles usage policies.** The site sends the Referer, uses one search per submit, and shows the attribution. The verification run checks that the Referer reaches them.

## Closing: layer audit and QA pass

Both run on the draft URL, before the production deploy.

1. `layer-auditor` with the draft URL: all checks, screenshots for the worst cases, `reports/layers-06.md`.
2. `qa-judge` with the draft URL: real network, phone and desktop, light and dark, `reports/qa-06.md`.
3. Triage: fix with tests and redeploy a new draft (two rounds at most), list the rest, and stop for the user. The production deploy waits for the user's yes.
