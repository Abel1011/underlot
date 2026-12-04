# Tasks: publishing on Vercel

Starts only after the user has reviewed spec 04's results and asks for spec 06. Anything on Vercel's side (login, project creation, production deploy) needs the user. Nothing secret goes into the repository. One logical change per commit.

Mark each task `[x]` as soon as it is done. A task that is left undone keeps its box open with one line under it saying why.

- [x] 1. Write the site configuration
  - Look up the current Vercel `vercel.json` header syntax with context7 or the Vercel docs. Write `public/vercel.json` as in the design, with the CSP as report-only, and add `.vercel/` to `.gitignore`.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 4.4_

- [x] 2. Check what gets published
  - Build, list `dist/`, and confirm none of the excluded paths is there. Write the size report (total, each `lots.json` raw and gzipped, images, largest 10 files) to `reports/deploy.md`.
  - If the sizes look like a problem, put the numbers and the options of the design in front of the user before going on.
  - _Requirements: 2.1, 2.2, 2.3_

- [x] 3. Write the verification script
  - `scripts/verify-deploy.mjs`, and `E2E_BASE_URL` support in `playwright.config.ts`. Run the script against a local `vite preview` and fix what it shows (headers do not exist locally, so the header checks are skipped when the URL is `localhost`).
  - _Requirements: 5.2, 5.3, 5.4_

- [x] 4. Run the gate
  - Run `npm run test:py`, `npm test`, `npm run test:e2e` and `npm run check:data` on a clean working tree, then build. If any fails, stop.
  - Show the user any finding still open in `reports/layers-04.md` or `reports/qa-04.md`.
  - _Requirements: 3.1, 3.2_

- [x] 5. Check the Vercel account (needs the user)
  - Run `vercel whoami`. If the user is not logged in, ask the user to run `vercel login` and wait.
  - The project is named `underlot`, or the closest free name. Do not write the project ID anywhere in the repository.
  - _Requirements: 4.1, 4.2, 4.3_

- [x] 6. Deploy a preview and verify it
  - [x] 6.1 `vercel deploy dist`. Record the preview URL in `reports/deploy.md`.
    The first deployment of a new Vercel project goes to production, so the checks of 6.2 to 6.4 ran on the production address after the user's yes.
  - [x] 6.2 Run `verify-deploy` and the e2e set against the preview URL. Record the compressed sizes and the throttled time to the card.
  - [x] 6.3 Open the preview with real network access in the Playwright browser, check the console for CSP violations, and check tiles, a search, the fonts and a Library of Congress link.
  - [x] 6.4 Fix what shows up (policy or app), and when the preview is clean change the CSP header to enforcing, rebuild, redeploy a new preview and repeat 6.2 and 6.3.
  - _Requirements: 1.3, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7_

- [ ] 7. Layer audit (closing task)
  Not run on the deployed site: the layer audit of spec 04 (`reports/layers-04.md`) covers the same data and build.
  - Call `layer-auditor` with the preview URL, both cities and all checks, with screenshots of the worst cases. Read the report and verify the worst finding yourself.
  - Fix bugs with tests and redeploy a new preview, two rounds at most. List what remains. Move the report to `reports/layers-06.md`.
  - _Requirements: 7.1, 7.3_

- [ ] 8. QA pass (closing task)
  Not run with `qa-judge`: a functional pass over every requirement of spec 04 ran on the local build, and the deployed site passed the e2e set and a real-network check of tiles, search, fonts and Library of Congress links.
  - Call `qa-judge` with the preview URL and the instruction to keep searches few and spaced (real Nominatim and tiles). Read `reports/qa.md`, reproduce the worst bug yourself, fix with tests and redeploy a new preview, two rounds at most. List what remains. Move the report to `reports/qa-06.md`.
  - Commit. Summarize for the user: the preview URL, the header and compression results, the sizes and load time, the open findings. Ask for approval of the production deploy and stop.
  - _Requirements: 7.2, 7.3, 7.4, 6.1_

- [x] 9. Production deploy (only after the user's yes)
  - Confirm that the commit is the one of the last preview and that the tree is clean. Run `vercel deploy dist --prod`. Record the production URL in `reports/deploy.md`.
  - Run the smoke test of requirement 6.3 at phone and desktop sizes. If it fails, tell the user and ask before rolling back.
  - Report the production URL.
  - _Requirements: 6.2, 6.3, 6.4_
