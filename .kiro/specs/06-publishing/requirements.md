# Requirements: publishing on Netlify (work order step 6)

## Introduction

The finished app and its data are published as a static site on Netlify (BRIEF.md section 10, "Publishing"; section 14, deliverables). The repository stays local (section 13), so the site is deployed from the built `dist/` with the Netlify CLI, not from a Git remote.

Creating a Netlify site, logging in and the production deploy are actions outside the machine and hard to undo. They happen only with the user's yes, and the login is done by the user.

**Facts known when this spec was written.**
- The data the app reads is large: the sheet images alone are about 181 MB in `assets/` and are copied into `data/<city>/sheets/` by the pipeline, plus web versions, line drawings and crops. `lots.json` of New Orleans holds about 8,400 buildings with outlines.
- Netlify compresses text files (HTML, CSS, JS, JSON) on its own. JPEG and PNG are not compressed again.
- The app calls only OpenStreetMap tiles, Nominatim and links to the Library of Congress. Fonts are self-hosted.
- A Netlify preview deploy (without `--prod`) gives a unique URL and does not touch the production site.
- `netlify init` connects a site to a Git remote. There is no remote, so it is not used.

## Requirements

### Requirement 1: Site configuration

**User story:** As the author, I want the site's build and headers written in the repository, so that a deploy is repeatable.

1. WHEN `netlify.toml` is read, IT SHALL set the build command to `npm run build`, the publish directory to `dist`, and the Node version to the one used locally.
2. WHEN a page or script is requested, THE headers SHALL set `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` and `Permissions-Policy` denying camera, microphone and geolocation, and the Referer sent to OpenStreetMap SHALL still identify the site (the tile policy needs it).
3. WHEN the headers are chosen, A Content-Security-Policy SHALL allow only the origin itself plus the app's external services (`tile.openstreetmap.org` for images and `nominatim.openstreetmap.org` for requests), `data:` and `blob:` images, and same-origin frames. It SHALL start as `Content-Security-Policy-Report-Only` on the draft and become enforcing only when the draft run shows no violation.
4. WHEN a file is cached, ITS rule SHALL be: hashed files under `/assets/` `public, max-age=31536000, immutable`; `*.json` under `/data/` `public, max-age=0, must-revalidate`; images under `/data/` `public, max-age=3600`; HTML `public, max-age=0, must-revalidate`.
5. WHEN a path does not exist, THE site SHALL answer 404 with Netlify's default page, and no single-page redirect SHALL exist (the app is multi-page).

### Requirement 2: What is published

**User story:** As the author, I want only the files the app needs on the public site, so that nothing internal leaks.

1. WHEN `dist/` is listed, IT SHALL contain the four HTML pages, the hashed assets and the allowlisted `data/` files, and SHALL NOT contain `assets/`, `readings/`, `corrections.json`, `work/`, `new-blocks/`, `CONTRACT.md`, source maps with source contents, `.tmp/`, `reports/`, `.kiro/` or `BRIEF.md`.
2. WHEN `dist/` is measured, THE report SHALL list the total size, the size of each city's `lots.json` raw and gzipped, the number and size of images, and the largest 10 files.
3. WHEN the site is reviewed for licenses, THE About page and the report SHALL carry the sources and licenses of section 8 (Library of Congress sheets, OldInsuranceMaps.net, OpenStreetMap contributors, Nominatim).

### Requirement 3: Gate before any deploy

**User story:** As the author, I want nothing to go out while a check is red.

1. WHEN a deploy is about to start, `npm run test:py`, `npm test`, `npm run test:e2e` and `npm run check:data` SHALL all pass on the same commit as the build, and the working tree SHALL be clean.
2. WHEN any open finding of `reports/layers-04.md` or `reports/qa-04.md` is still listed for the user, IT SHALL be shown to the user before the deploy.

### Requirement 4: Tooling and account

**User story:** As the author, I want the CLI set up without my secrets going into the repository.

1. WHEN the CLI is needed, IT SHALL be run with `npx` at a pinned version, or installed as a pinned dev dependency, and SHALL not be installed globally without the user's yes.
2. WHEN login is needed, THE user SHALL run `netlify login` themselves. No token, site ID or credential SHALL be written to the repository, to `netlify.toml`, to a report or to a commit.
3. WHEN a site must be created or linked, THE agent SHALL ask the user for the site name and team, SHALL not use `netlify init`, and SHALL create or link the site by name through the CLI.
4. WHEN the link is saved, THE `.netlify/` folder SHALL be in `.gitignore`.

### Requirement 5: Draft deploy and verification

**User story:** As the author, I want to see the site live on a private URL before it goes public.

1. WHEN the draft is deployed, IT SHALL use `netlify deploy --dir dist` without `--prod`, and the CLI's draft URL SHALL be recorded in `reports/deploy.md`.
2. WHEN the draft is requested, EACH page and `data/cities.json` SHALL answer 200 and the headers of requirement 1 SHALL be present.
3. WHEN a JSON file is requested with `Accept-Encoding: br, gzip`, THE response SHALL be compressed and its transferred size SHALL be recorded.
4. WHEN the scenarios of BRIEF.md 11.3 run against the draft URL (the base URL set by an environment variable, external services still answered locally), THEY SHALL pass at phone and desktop sizes with a clean console.
5. WHEN the draft is opened with real network access in a real browser, THE console SHALL show no CSP violation, and the map tiles, a Nominatim search, the self-hosted fonts and a Library of Congress link SHALL work.
6. WHEN the draft meets the checks, THE CSP SHALL move from report-only to enforcing, and the draft SHALL be deployed and checked again.
7. WHEN the draft loads the card for a lot on a throttled "Fast 4G" run, THE time to the card SHALL be recorded.

### Requirement 6: Production deploy

**User story:** As the author, I want the public site only when I say so.

1. WHEN the checks of requirement 5 pass, THE agent SHALL ask the user for approval of the production deploy and SHALL not deploy before it.
2. WHEN the user approves, THE agent SHALL run `netlify deploy --dir dist --prod` for the same commit as the draft, and record the production URL and the deploy ID in `reports/deploy.md`.
3. WHEN production is live, THE smoke test SHALL load each page, search one address, open one example, open the 3D view, open the report, and check the console, on a phone-sized and a desktop-sized browser.
4. WHEN anything fails in production, THE agent SHALL tell the user and, with the user's yes, roll back to the previous deploy in the Netlify UI or CLI.

### Requirement 7: Closing

**User story:** As the author, I want the live site inspected independently.

1. WHEN the draft is verified, A layer audit SHALL run on the draft URL (all checks, with screenshots) and its report SHALL be saved as `reports/layers-06.md`.
2. WHEN the audit is done, THE `qa-judge` SHALL run on the draft URL with real network access, and its report SHALL be saved as `reports/qa-06.md`.
3. WHEN either report lists a bug, THE bug SHALL be fixed with a test and redeployed to a new draft, or listed for the user with its measurement.
4. WHEN the closing tasks are done, THE work SHALL stop for the user's review and approval before the production deploy.
