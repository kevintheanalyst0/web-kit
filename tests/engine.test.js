import test from "node:test";
import assert from "node:assert/strict";
import { Dataset, Engine, DrillPath, encodeState, decodeState, isoToDay } from "../src/core/index.js";
import { hasSample, salesRecords } from "./helpers.js";

const skip = !hasSample && "sample data from repos/common is not present";
const SCHEMA = [
  { name: "order_id", type: "text" }, { name: "date", type: "date" }, { name: "branch", type: "text" },
  { name: "category", type: "text" }, { name: "product", type: "text" }, { name: "salesperson_id", type: "text" },
  { name: "quantity", type: "number" }, { name: "total", type: "number" },
];

async function build() {
  const records = await salesRecords();
  const ds = Dataset.fromRecords(records, SCHEMA);
  ds.derive("month", "date", "month").derive("year", "date", "year").derive("weekday", "date", "weekday");
  return { records, ds, engine: new Engine(ds) };
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} vs ${b}`);

test("totals and group-by match an independent calculation", { skip }, async () => {
  const { records, engine } = await build();
  near(engine.totals([{ name: "t", op: "sum", column: "total" }]).t, sum(records.map((r) => r.total)));
  assert.equal(engine.count(), records.length);
  const byBranch = engine.query({ dims: ["branch"], measures: [{ name: "t", op: "sum", column: "total" }, { name: "orders", op: "distinct", column: "order_id" }] });
  for (const row of byBranch) {
    const mine = records.filter((r) => r.branch === row.branch);
    near(row.t, sum(mine.map((r) => r.total)));
    assert.equal(row.orders, new Set(mine.map((r) => r.order_id)).size);
  }
});

test("a click on a chart element filters every other chart (cross-filtering)", { skip }, async () => {
  const { records, engine } = await build();
  engine.select("branch", "Zamora");
  const byCategory = engine.query({ dims: ["category"], measures: [{ name: "t", op: "sum", column: "total" }] });
  for (const row of byCategory) {
    near(row.t, sum(records.filter((r) => r.branch === "Zamora" && r.category === row.category).map((r) => r.total)));
  }
  // the chart that owns the selection ignores its own filter so the other options stay visible
  const branches = engine.query({ dims: ["branch"], measures: [{ name: "t", op: "sum", column: "total" }], exclude: ["branch"] });
  assert.equal(branches.length, 4);
  // clicking the same element again clears it
  engine.select("branch", "Zamora");
  assert.equal(engine.has("branch"), false);
});

test("filters combine, ranges work and clearAll resets", { skip }, async () => {
  const { records, engine } = await build();
  engine.toggle("category", "Bebidas");
  engine.toggle("category", "Limpieza");
  engine.setRange("date", isoToDay("2026-10-01"), isoToDay("2026-10-31"));
  const expected = records.filter((r) => ["Bebidas", "Limpieza"].includes(r.category) && r.date >= "2026-10-01" && r.date <= "2026-10-31");
  assert.equal(engine.count(), expected.length);
  near(engine.totals([{ name: "t", op: "sum", column: "total" }]).t, sum(expected.map((r) => r.total)));
  engine.clearAll();
  assert.equal(engine.count(), records.length);
});

test("subscribers are notified and caches are refreshed", { skip }, async () => {
  const { engine } = await build();
  let calls = 0;
  const off = engine.subscribe(() => calls++);
  const before = engine.count();
  engine.select("branch", "Uruapan");
  assert.ok(engine.count() < before);
  engine.clear("branch");
  off();
  engine.select("branch", "Uruapan");
  assert.equal(calls, 2);
});

test("drill-down walks year > month and back up", { skip }, async () => {
  const { records, engine } = await build();
  const drill = new DrillPath(engine, ["year", "month"]);
  assert.equal(drill.dimension, "year");
  const years = engine.query({ dims: ["year"], measures: [{ name: "n", op: "count" }] }).map((r) => r.year).sort();
  assert.deepEqual(years, ["2025", "2026"]);
  assert.ok(drill.down("2026"));
  assert.equal(drill.dimension, "month");
  const months = engine.query({ dims: ["month"], measures: [{ name: "n", op: "count" }] }).map((r) => r.month);
  assert.ok(months.every((m) => m.startsWith("2026-")));
  assert.equal(drill.canDrillDown, false);
  assert.deepEqual(drill.breadcrumb(), [{ column: "year", value: "2026" }]);
  drill.up();
  assert.equal(engine.has("year"), false);
  assert.equal(engine.count(), records.length);
});

test("view state survives the URL hash", { skip }, async () => {
  const { engine } = await build();
  engine.select("branch", "Pátzcuaro");
  engine.setRange("date", isoToDay("2026-09-01"), isoToDay("2026-09-30"));
  const hash = encodeState({ page: "productos", filters: engine.snapshot(), drill: { level: 0, path: [] } });
  assert.match(hash, /^v1\.[A-Za-z0-9_-]+$/);
  const expected = engine.count();
  engine.clearAll();
  const state = decodeState("#" + hash);
  assert.equal(state.page, "productos");
  engine.restore(state.filters);
  assert.equal(engine.count(), expected);
  assert.equal(decodeState("basura"), null);
  assert.equal(decodeState("v1.%%%"), null);
});

test("detail rows: search, sort and pagination", { skip }, async () => {
  const { records, engine } = await build();
  engine.select("branch", "Zamora");
  const page = engine.rows({ columns: ["order_id", "product", "total"], search: "arroz", sortBy: "total", desc: true, limit: 5 });
  const expected = records.filter((r) => r.branch === "Zamora" && r.product.toLowerCase().includes("arroz"));
  assert.equal(page.total, expected.length);
  assert.equal(page.rows.length, Math.min(5, expected.length));
  const totals = page.rows.map((r) => r.total);
  assert.deepEqual(totals, [...totals].sort((a, b) => b - a));
  const second = engine.rows({ columns: ["order_id", "product"], search: "arroz", sortBy: "total", desc: true, limit: 5, offset: 5 });
  assert.equal(second.rows.length, Math.max(0, Math.min(5, expected.length - 5)));
});

test("slicer list and date extent", { skip }, async () => {
  const { records, engine } = await build();
  const list = engine.distinct("category");
  assert.equal(list.length, 5);
  assert.equal(sum(list.map((x) => x.count)), records.length);
  const ext = engine.extent("date");
  assert.equal(ext.min, isoToDay(records.map((r) => r.date).sort()[0]));
});

test("100,000 rows stay fast enough for a phone", async () => {
  const n = 100000;
  const branches = ["A", "B", "C", "D"], cats = ["x", "y", "z", "w", "v"];
  const t0 = performance.now();
  const records = Array.from({ length: n }, (_, i) => ({ branch: branches[i % 4], category: cats[i % 5], date: `2026-${String((Math.floor(i / 4) % 12) + 1).padStart(2, "0")}-${String((i % 27) + 1).padStart(2, "0")}`, total: (i % 97) + 0.5 }));
  const ds = Dataset.fromRecords(records, [{ name: "branch", type: "text" }, { name: "category", type: "text" }, { name: "date", type: "date" }, { name: "total", type: "number" }]);
  ds.derive("month", "date", "month");
  const buildMs = performance.now() - t0;
  const engine = new Engine(ds);
  const t1 = performance.now();
  engine.select("branch", "A");
  const a = engine.query({ dims: ["category"], measures: [{ name: "t", op: "sum", column: "total" }] });
  const b = engine.query({ dims: ["month"], measures: [{ name: "t", op: "sum", column: "total" }], sort: { by: "month" } });
  const queryMs = performance.now() - t1;
  assert.equal(a.length, 5);
  assert.equal(b.length, 12);
  console.log(`  perf: build ${buildMs.toFixed(0)} ms, filter + 2 queries ${queryMs.toFixed(0)} ms (100,000 rows)`);
  assert.ok(buildMs < 3000, `build too slow: ${buildMs}`);
  assert.ok(queryMs < 250, `queries too slow: ${queryMs}`);
});

test("drill state is recomputed when filters change from outside", { skip }, async () => {
  const { engine } = await build();
  const drill = new DrillPath(engine, ["year", "month"]);
  engine.setIn("year", ["2026"]);
  drill.syncFromEngine();
  assert.equal(drill.level, 1);
  assert.deepEqual(drill.path, ["2026"]);
  engine.clear("year");
  drill.syncFromEngine();
  assert.equal(drill.level, 0);
});
