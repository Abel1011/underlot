# Tasks: publishing on Netlify

Starts only after the user has reviewed spec 04's results and asks for spec 06. Anything on Netlify's side (login, site creation, deploys) needs the user. Nothing secret goes into the repository. One logical change per commit.

Mark each task `[x]` as soon as it is done. A task that is left undone keeps its box open with one line under it saying why.

- [ ] 1. Write the site configuration
  - Look up the current Netlify `netlify.toml` header syntax with context7 or the Netlify docs. Write `netlify.toml` as in the design, with the CSP as report-only, and add `.netlify/` to `.gitignore`.
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 4.4_

- [ ] 2. Check what gets published
  - Build, list `dist/`, and confirm none of the excluded paths is there. Write the size report (total, each `lots.json` raw and gzipped, images, largest 10 files) to `reports/deploy.md`.
  - If the sizes look like a problem, put the numbers and the options of the design in front of the user before going on.
  - _Requirements: 2.1, 2.2, 2.3_

- [ ] 3. Write the verification script
  - `scripts/verify-deploy.mjs`, and `E2E_BASE_URL` support in `playwright.config.ts`. Run the script against a local `vite preview` and fix what it shows (headers do not exist locally, so the header checks are skipped when the URL is `localhost`).
  - _Requirements: 5.2, 5.3, 5.4_

- [ ] 4. Run the gate
  - Run `npm run test:py`, `npm test`, `npm run test:e2e` and `npm run check:data` on a clean working tree, then build. If any fails, stop.
  - Show the user any finding still open in `reports/layers-04.md` or `reports/qa-04.md`.
  - _Requirements: 3.1, 3.2_

- [ ] 5. Set up the Netlify account and the site (needs the user)
  - Add `netlify-cli` as a pinned dev dependency. Run `npx netlify status`. If the user is not logged in, ask the user to run `netlify login` and wait.
  - Ask the user for the site name and team. Create or link the site by name. Do not run `netlify init`. Do not write the site ID anywhere in the repository.
  - _Requirements: 4.1, 4.2, 4.3_

- [ ] 6. Deploy a draft and verify it
  - [ ] 6.1 `npx netlify deploy --dir dist`. Record the draft URL in `reports/deploy.md`.
  - [ ] 6.2 Run `verify-deploy` and the e2e set against the draft URL. Record the compressed sizes and the throttled time to the card.
  - [ ] 6.3 Open the draft with real network access in the Playwright browser, check the console for CSP violations, and check tiles, a search, the fonts and a Library of Congress link.
  - [ ] 6.4 Fix what shows up (policy or app), and when the draft is clean change the CSP header to enforcing, rebuild, redeploy a new draft and repeat 6.2 and 6.3.
  - _Requirements: 1.3, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7_

- [ ] 7. Layer audit (closing task)
  - Call `layer-auditor` with the draft URL, both cities and all checks, with screenshots of the worst cases. Read the report and verify the worst finding yourself.
  - Fix bugs with tests and redeploy a new draft, two rounds at most. List what remains. Move the report to `reports/layers-06.md`.
  - _Requirements: 7.1, 7.3_

- [ ] 8. QA pass (closing task)
  - Call `qa-judge` with the draft URL and the instruction to keep searches few and spaced (real Nominatim and tiles). Read `reports/qa.md`, reproduce the worst bug yourself, fix with tests and redeploy a new draft, two rounds at most. List what remains. Move the report to `reports/qa-06.md`.
  - Commit. Summarize for the user: the draft URL, the header and compression results, the sizes and load time, the open findings. Ask for approval of the production deploy and stop.
  - _Requirements: 7.2, 7.3, 7.4, 6.1_

- [ ] 9. Production deploy (only after the user's yes)
  - Confirm that the commit is the one of the last draft and that the tree is clean. Run `npx netlify deploy --dir dist --prod`. Record the production URL and deploy ID in `reports/deploy.md`.
  - Run the smoke test of requirement 6.3 at phone and desktop sizes. If it fails, tell the user and ask before rolling back.
  - Report the production URL.
  - _Requirements: 6.2, 6.3, 6.4_
