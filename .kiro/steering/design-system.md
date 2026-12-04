---
inclusion: fileMatch
fileMatchPattern: ["**/*.css", "*.html", "src/**/*.ts"]
---
# Visual design: "boring log"

Source: BRIEF.md section 9, with the screens of section 8. Cool gray technical paper, black ink, a drafting grid and one hazard color. Risk level reads by hatching, not by color.

## Tokens (CSS custom properties, one definition each, light and dark)

| Token | Light | Dark |
|---|---|---|
| paper | `#e8ebed` | `#0f1214` |
| panel | `#f3f5f6` | `#151a1d` |
| card | `#fcfdfd` | `#1a2024` |
| ink | `#13171a` | `#e4e9ec` |
| soft text | `#58626a` | `#9aa4ab` |
| faint text | `#8b949b` | `#6c767d` |
| border | `#c5cbd0` | `#2b3338` |
| hairline | `#dde2e5` | `#232a2f` |
| acid (hazard) | `#c8e62f` | `#c8e62f` |
| risk text | `#4f6200` | `#c8e62f` |
| verification yes | `#3d6b62` | `#7fb8aa` |
| accent (primary buttons, active chips) | ink on `#f3f5f6` | `#e4e9ec` on `#0f1214` |

Materials (only for Sanborn data): brick `#e3a094`, wood `#ebcf73`, stone or concrete `#9cbad9`, iron `#a9a7a0`. Shadow: `0 1px 0 #fff inset, 0 1px 2px #13171a14, 0 8px 24px -12px #13171a33`.

Dark mode follows `prefers-color-scheme`. The report stays light (`data-theme="light"`).

## Hatching

- Dense (on site): `repeating-linear-gradient(-45deg, ink 0 1.6px, #c8e62f 1.6px 5px)`; dark mode stripes `#0f1214`.
- Loose (nearby): `repeating-linear-gradient(-45deg, ink 0 1px, transparent 1px 8px)`; dark mode stripes acid green.
- Empty: no risk. Define the three once as classes or variables and reuse them in the top bar strip, stamp, chip swatch, record column, tab bar, markers and report.
- Acid green always carries ink on top of it (text, border or hatching). Never acid text on a light background (use the risk text color).

## Type

Barlow Condensed 700 uppercase for headlines and big figures. IBM Plex Sans 15 px / 1.55 for text. IBM Plex Mono for data, labels, section headings (11 px uppercase, 0.14em tracking, a hairline running to the right) and captions. Text selection: acid with ink. Sizes of headlines per screen are in section 8. The fonts are self-hosted (`@fontsource`, see `tech.md`) with `system-ui`, `ui-monospace` and `Arial Narrow` as fallbacks.

## Components

Stamp (verdict), distance tags, label highlight, cards (6 px radius), buttons (600 14 px, 5 px radius), inputs (16 px, acid focus ring at 60%), focus outline (2 px ink plus a 5 px acid halo), lot record and report tables (1.5 px ink frame, mono year column, 34 px hatching column). Exact specs in section 9.

## Rules

- Controls are at least 40 px tall on touch, and every control is reachable by keyboard with a visible focus state.
- Contrast: body text meets WCAG AA in both modes. Check the risk text color on paper.
- At 375 px nothing scrolls sideways. Long links wrap.
- Motion: only the transitions of section 9. With `prefers-reduced-motion` transitions and animations are off.
- The logo is an inline SVG: an ink plate with a dotted house, a ground line and an acid capsule (the buried tank), in the panel color. UNDER carries a 4 px dense-hatching strip.
