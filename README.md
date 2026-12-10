# web-kit

Shared front end for the Cuadra demo web apps. Premium look, file intake, and an interactive
dashboard engine in the style of Power BI/Tableau. Plain HTML/CSS/JavaScript, no framework, no build step,
no CDN, no trackers. Works offline once loaded. Free tools only.

## What is in it

| Folder | What |
|---|---|
| `src/core/` | **Headless logic** (no DOM, runs in browser, Node tests and a future server): number/date parsing for Mexican formats, CSV, schema detection, typed `Dataset`, `Engine` (filters, cross-filtering, aggregation, drill-down), URL-hash state, CSV/Excel export, intake of CSV/Excel. |
| `src/ui/` | **Interface layer** (optional): components, charts (ECharts), `Dashboard` (slicers, chips, pages, drawer, share view), `parseFile` (reads the file in a Web Worker). |
| `src/styles/` | `tokens.css` (design tokens) and `kit.css` (components, mobile first). |
| `vendor/` | Apache ECharts 6.1.0 and SheetJS Community 0.20.3, copied in (see `vendor/VENDOR.md`). |
| `demo/` | A sales dashboard that proves the kit end to end, plus the in-browser self-test. |
| `tests/` | Node tests for the core. |
| `tools/` | Static server, screenshot and browser-test runners, kit sync script. |
| `docs/screenshots/` | Design review captures (phone and desktop). |

## Commands

```bash
npm test                # 25 core tests (Node's built-in runner)
npm run sync-sample     # copy sample CSVs from ../common (the single source of sample data)
npm run serve           # http://127.0.0.1:4173/demo/index.html  (add ?sample to skip the upload screen)
npm run browser-test    # real-browser checks: real clicks, drill-down, shared view, privacy guarantee
npm run shots           # phone and desktop screenshots into docs/screenshots/
```

Browser tools launch the Windows Edge/Chrome from WSL (override with `EDGE_PATH`). Results travel back by
HTTP because Windows' localhost is not reachable from WSL. Edge will not open windows narrower than about
500 px, so phone captures render the page inside an iframe of the real width.

## Using the kit in a service repo

1. From this repo: `node tools/sync-kit.mjs ../<service-repo>` copies `src/` and `vendor/` into
   `<service-repo>/kit/` and writes `kit/VERSION`. (A copy, not a submodule, so a service deploys as plain
   static files.) Keep the `kit/src` + `kit/vendor` layout: the worker relies on it.
2. In the page:

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; base-uri 'none'; form-action 'none'">
<link rel="stylesheet" href="kit/src/styles/tokens.css">
<link rel="stylesheet" href="kit/src/styles/kit.css">
<script src="kit/vendor/echarts/echarts.min.js"></script>
<script type="module" src="app.js"></script>
```

3. In `app.js`:

```js
import { Dataset, Engine, matchColumns, toRecords } from "./kit/src/core/index.js";
import { Dropzone, Dashboard, parseFile } from "./kit/src/ui/index.js";
```

See `demo/main.js` for a complete example (intake, column matching, dataset, engine, dashboard with pages).

## The privacy guarantee (and how it is checked)

Files are read and processed in the user's browser; nothing is uploaded. The recommended CSP above only allows
requests to the page's own origin. `npm run browser-test` proves it in a real browser: the app makes no
third-party requests, and deliberate attempts to send data elsewhere (fetch, image beacon) are blocked.

## Dashboard engine in one minute

```js
const engine = new Engine(dataset);            // columnar data, filters live here
engine.select("branch", "Zamora");             // click on a chart element (again to clear)
engine.toggle("category", "Bebidas");          // slicer item (multi-select)
engine.setRange("date", fromDay, toDay);       // date range slicer
engine.query({ dims: ["month"], measures: [{ name: "v", op: "sum", column: "total" }], exclude: ["month"] });
```

`Dashboard` wires charts, slicers, chips, drill-down (`drill: ["month","date"]`), pages, the phone filter
drawer and the shareable URL hash. Widgets: `kpi`, `chart` (`bar`, `hbar`, `line`, `donut`), `table`, `custom`.
Performance target: about 100,000 rows on a mid-range phone (tested: building a 100,000-row dataset about
150 ms, filtering plus two aggregations about 6 ms on the development machine).

## Design tokens and white-labeling

All colors, type and radii are CSS variables in `src/styles/tokens.css`. To brand a service for a client,
override them after loading the kit (never edit the kit):

```css
:root { --kit-accent: #0a7d5a; --kit-radius: 12px; }
```

The brand name is a setting of `Dashboard` (`brand: "Cuadra"`). The accent is a calm blue; **no violet**.

## Flexibility on purpose

The core has no screen dependency and the interface layer is optional, so a very custom client (their own UI,
Excel-native or Power BI delivery) can reuse the logic and its tests as the specification. Such variants are
custom projects.

## Known limits

- Phone checks use a Chromium window of phone width; real iPhone Safari is not tested from here.
- Not for more than roughly 300,000 rows in the browser (intake refuses larger files with a clear message).
- The in-browser test drives real mouse events on the charts but does not cover touch gestures.
