# Design: publishing on Vercel

## Approach

Deploy the prebuilt `dist/` with the Vercel CLI (`vercel deploy dist`), as a static site. Deploying the built folder uploads only what the site serves (about 92 MB), under the 100 MB upload limit of a CLI deployment on the Hobby plan; a build on Vercel would upload `assets/` too. The headers live in `public/vercel.json`, which Vite copies to the root of `dist/`, so every deploy of the folder carries them.

Flow: gate, build, preview deploy, verify, closing audit and QA on the preview, user approval, production deploy, smoke test.

## `public/vercel.json`

```json
{
  "cleanUrls": false,
  "trailingSlash": false,
  "headers": [
    { "source": "/(.*)", "headers": [
      { "key": "X-Content-Type-Options", "value": "nosniff" },
      { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
      { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=()" },
      { "key": "Content-Security-Policy-Report-Only", "value": "<policy below>" } ] },
    { "source": "/assets/(.*)", "headers": [ { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" } ] },
    { "source": "/data/(.*).json", "headers": [ { "key": "Cache-Control", "value": "public, max-age=0, must-revalidate" } ] },
    { "source": "/data/(.*)/(sheets|crops)/(.*)", "headers": [ { "key": "Cache-Control", "value": "public, max-age=3600" } ] }
  ]
}
```

Check the patterns against the current Vercel configuration reference (context7 or the Vercel docs) before writing the file. A header check in the verify step confirms every rule on a real response.

**Policy (starting point).**
`default-src 'self'; img-src 'self' data: blob: https://tile.openstreetmap.org; connect-src 'self' https://nominatim.openstreetmap.org; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; worker-src 'self' blob:; frame-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'`

Why `'unsafe-inline'` for styles: Leaflet and the card write inline `style` attributes. Fonts are self-hosted, so no font service appears in the policy. The three.js ground texture reads OSM tiles as images with CORS, so `img-src` already covers them, and the tile server sends the CORS header the texture needs. A violation found on the preview changes the policy, not the app, unless the app is loading something it should not.

## Decisions

| Point | Decision | Why |
|---|---|---|
| CLI | The Vercel CLI the user already has (`vercel.cmd` on Windows), logged in by the user. | No new install, and no token in the repository. |
| Project | `vercel deploy dist` creates the project on the first deploy; the name is `underlot`, or the closest free name, so the public address is `<name>.vercel.app`. | The production address carries only the project name. |
| Preview first | The first deploy is a preview (without `--prod`). Only the production address is shared; preview addresses carry the account name. | A private run before the site is public. |
| Cache of data images | 1 hour. | File names are not hashed and the data can be rebuilt. A long cache would show stale sheets after a rebuild. |
| CSP rollout | Report-only first, enforcing after a clean preview. | A wrong policy would break the map or the fonts silently. |
| Secrets | None in the repository. The CLI keeps the login in the user's profile and `.vercel/` holds the project link (ignored). | Section "Security" of the working rules. |
| Rollback | Promote the previous deployment again (`vercel rollback` or the dashboard) after the user's yes. | Deployments are immutable. |

## Verification script

`scripts/verify-deploy.mjs <url>` (Node, no dependencies) requests each page, `/data/cities.json`, both `lots.json`, one image and one crop. It prints status, `content-type`, `content-encoding`, `cache-control`, the CSP header name and transferred bytes, and exits 1 on any status other than 200 or any missing header. Playwright runs the e2e set against the same URL through `E2E_BASE_URL`; when it is set the config skips `webServer`. Routing of external services stays on, so these runs verify the site and its headers, not the live services.

The real-service check is the `qa-judge` run on the preview URL. It uses the real tiles, fonts and Nominatim like a person, and a CSP violation shows up in its console findings.

## Sizes

The first thing the task measures is the size of `dist/`. The sheet images dominate. The full crops stay in `assets/`; the 3D viewer loads a 1,600 px version of each crop (approved deviation 4), which keeps `dist/` under the CLI upload limit and the 3D view light on a phone.

## Risks

- **Bandwidth.** One 3D session loads a few 1,600 px sheet images of about 0.3 MB. Many visitors on a free plan may use up the bandwidth. Report it, do not guess.
- **CSP breaks something.** The report-only step is the guard.
- **Stale cache.** JSON is revalidated on every request. Images can be 1 hour old after a rebuild.
- **Nominatim and tiles usage policies.** The site sends the Referer, uses one search per submit, and shows the attribution. The verification run checks that the Referer reaches them.

## Closing: layer audit and QA pass

Both run on the preview URL, before the production deploy.

1. `layer-auditor` with the preview URL: all checks, screenshots for the worst cases, `reports/layers-06.md`.
2. `qa-judge` with the preview URL: real network, phone and desktop, light and dark, `reports/qa-06.md`.
3. Triage: fix with tests and redeploy a new preview (two rounds at most), list the rest, and stop for the user. The production deploy waits for the user's yes.
