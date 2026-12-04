---
inclusion: fileMatch
fileMatchPattern: ["src/**/*.ts", "*.html", "vite.config.ts", "public/vercel.json"]
---
# App rules

Source: BRIEF.md sections 7, 8 and 10.

## Structure

- Plain modules, no framework. Each page has one entry module that wires modules together. Modules export functions and types, and keep DOM work at the edges.
- Pure logic (`geo`, `sanborn`, `analysis`) has no DOM and no `fetch`, takes the data as an argument, and is the same code the card, the report and the 3D panel call. Do not recompute a verdict, a distance tier, a risk name or a history line in a second place.
- Types for the data contract live in `src/data/types.ts` and mirror BRIEF.md section 5.
- UI strings that the brief gives exactly are constants in one module and used verbatim (headlines, stamps, advice, empty states, error messages, data-gap sentences). No string is built from a number that is not in the data.

## State and URL

- The query holds the lot: `?city=<id>&lon=<6 decimals>&lat=<6 decimals>&address=<text>`. The hash holds the view: none (Map), `#3d`, `#report`, `#about`.
- A view change pushes a history entry. Choosing a lot replaces the query with `replaceState`. `popstate` and `hashchange` restore the view and the lot. Report without a lot falls back to Map. Back and the Android back gesture must work.
- Searches are numbered. A reply that arrives after a newer search, an example or a map click is dropped. Nothing writes to the card from a stale async call.
- `embed=1` hides the header and back links of the viewer and the report, which stay usable on their own.

## Behavior

- Errors are shown to the person, in the words of the brief, and leave the previous card as it was. The console stays clean: no uncaught errors, no failed requests in normal use.
- Data loads with up to 5 attempts. A failure shows the card "Couldn't load the data for <city>" with the error.
- Nominatim: one request per submit, `format=jsonv2&limit=1`, `viewbox` of the city center ±0.08° longitude and ±0.06° latitude. Never on every keystroke.
- Leaflet: sheets are placed with a CSS `matrix()` from `corners_m` and clipped per block. Re-place them on zoom and during the zoom animation.
- three.js: dispose geometries, materials and textures when a year or block set unloads. Load a sheet texture only when its year is selected. Cap pixel ratio at 2.
- Accessibility: landmarks and headings in order, labels on inputs, `aria-current` on the active tab, `aria-live` on the search status, alt text on evidence crops ("<risk name>, <year> sheet crop"), focus returns to the trigger when the enlarged crop closes.
- No `localStorage` use except the verification answers, per city.
- No analytics, no third-party scripts, no cookies.

## Testing hooks

Add a `data-testid` only where no role, label or text identifies the element. Tests prefer roles and visible text, because a user finds things that way.
