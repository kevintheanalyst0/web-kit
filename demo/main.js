// Demo: proves the kit end to end. Drop a sales file (or use the sample data) and get an interactive dashboard.
import { parseBuffer, toRecords, matchColumns, Dataset, Engine, IntakeError } from "../src/core/index.js";
import { h, clear, Dropzone, Banner, Loading, Dashboard, parseFile } from "../src/ui/index.js";

const app = document.getElementById("app");
const VENDOR = "../vendor/";
const BRAND = "Cuadra"; // working brand name; one line to change (white-label friendly)

const REQUIRED = [
  { key: "date", label: "Fecha", aliases: ["date", "fecha de venta"] },
  { key: "branch", label: "Sucursal", aliases: ["branch", "branch_name", "tienda"] },
  { key: "category", label: "Categoría", aliases: ["category", "categoria", "linea"] },
  { key: "product", label: "Producto", aliases: ["product", "product_name", "articulo"] },
  { key: "seller", label: "Vendedor", aliases: ["salesperson", "salesperson_name", "agente"] },
  { key: "quantity", label: "Cantidad", aliases: ["quantity", "unidades", "piezas"] },
  { key: "total", label: "Total", aliases: ["importe", "venta", "monto", "ventas"] },
  { key: "order", label: "Pedido", aliases: ["order_id", "folio", "ticket"] },
];

function showIntake(message) {
  clear(app);
  document.body.classList.add("kit");
  app.append(
    h("header", { class: "kit-header" }, h("div", { class: "kit-header-inner" }, h("span", { class: "kit-brand" }, BRAND), h("span", { class: "kit-title" }, "Demo · Ventas"))),
    h("main", { class: "kit-main", style: "max-width:720px" },
      h("div", { style: "margin:28px 0 20px" }, h("h1", { style: "font-size:30px" }, "Tus ventas, en un tablero"), h("p", { class: "kit-hint", style: "font-size:15px;margin:8px 0 0" }, "Suelta tu archivo y explora los números con filtros, clics y desgloses.")),
      message && Banner({ kind: message.kind, text: message.text }),
      Dropzone({ title: "Arrastra tu archivo de ventas", hint: "Excel (.xlsx) o CSV con fecha, sucursal, producto, vendedor, cantidad y total", onFile: handleFile, onSample: loadSample })));
}

async function handleFile(file) {
  clear(app);
  app.append(Loading("Leyendo tu archivo…"));
  try {
    const parsed = await parseFile(file, { vendorBase: VENDOR });
    const table = parsed.tables[0];
    const { mapping, missing } = matchColumns(table.headers, REQUIRED);
    if (missing.length) {
      showIntake({ kind: "error", text: `A tu archivo le faltan estas columnas: ${missing.join(", ")}. Revisa los nombres de las columnas e inténtalo de nuevo.` });
      return;
    }
    const records = toRecords(table).map((r) => Object.fromEntries(REQUIRED.map((c) => [c.key, r[mapping[c.key]]])));
    startDashboard(records, `${file.name}`);
  } catch (err) {
    showIntake({ kind: "error", text: err instanceof IntakeError ? err.message : "No pudimos leer el archivo. Inténtalo con otro." });
  }
}

async function loadSample() {
  clear(app);
  app.append(Loading("Cargando datos de ejemplo…"));
  try {
    const load = async (f) => toRecords(parseBuffer(new Uint8Array(await (await fetch(`./data/${f}`)).arrayBuffer()), f).tables[0]);
    const [sales, products, branches, people] = await Promise.all(["sales.csv", "products.csv", "branches.csv", "salespeople.csv"].map(load));
    const P = new Map(products.map((p) => [p.product_id, p]));
    const B = new Map(branches.map((b) => [b.branch_id, b]));
    const S = new Map(people.map((s) => [s.salesperson_id, s]));
    const records = sales.map((s) => ({
      date: s.date, branch: B.get(s.branch_id).branch_name, category: P.get(s.product_id).category, product: P.get(s.product_id).product_name,
      seller: S.get(s.salesperson_id).salesperson_name, quantity: s.quantity, total: s.total, order: s.order_id,
    }));
    startDashboard(records, "Datos de ejemplo");
  } catch {
    showIntake({ kind: "error", text: "No se pudieron cargar los datos de ejemplo." });
  }
}

function startDashboard(records, sourceName) {
  const ds = Dataset.fromRecords(records, [
    { name: "date", type: "date" }, { name: "branch", type: "text" }, { name: "category", type: "text" }, { name: "product", type: "text" },
    { name: "seller", type: "text" }, { name: "quantity", type: "number" }, { name: "total", type: "number" }, { name: "order", type: "text" },
  ]);
  ds.derive("year", "date", "year").derive("month", "date", "month").derive("weekday", "date", "weekday");
  const engine = new Engine(ds);
  const sum = { op: "sum", column: "total" };
  window.__engine = engine; // handy for the browser tests

  clear(app);
  window.__dashboard = new Dashboard({
    root: app, engine, brand: BRAND, title: `Ventas · ${sourceName}`, vendorBase: VENDOR, exportName: "ventas",
    onChangeFile: () => showIntake(),
    slicers: [
      { type: "dateRange", column: "date", label: "Fechas" },
      { column: "branch", label: "Sucursal" },
      { column: "category", label: "Categoría" },
      { column: "seller", label: "Vendedor" },
    ],
    pages: [
      { id: "resumen", title: "Resumen", widgets: [
        { type: "kpi", span: 3, label: "Ventas", measure: sum, format: "money" },
        { type: "kpi", span: 3, label: "Pedidos", measure: { op: "distinct", column: "order" }, format: "int" },
        { type: "kpi", span: 3, label: "Ticket promedio", format: "money", compute: (e) => { const t = e.totals([{ name: "s", ...sum }, { name: "o", op: "distinct", column: "order" }]); return t.o ? t.s / t.o : null; } },
        { type: "kpi", span: 3, label: "Unidades vendidas", measure: { op: "sum", column: "quantity" }, format: "int" },
        { type: "chart", id: "tiempo", span: 8, kind: "line", title: "Ventas en el tiempo", drill: ["month", "date"], measure: sum, format: "money", labelFormat: ["month", "date"], sort: "dim" },
        { type: "chart", span: 4, kind: "donut", title: "Por categoría", dim: "category", measure: sum, format: "money" },
        { type: "chart", span: 6, kind: "hbar", title: "Por sucursal", dim: "branch", measure: sum, format: "money" },
        { type: "chart", span: 6, kind: "hbar", title: "Productos más vendidos", dim: "product", measure: sum, format: "money", limit: 8 },
      ] },
      { id: "vendedores", title: "Vendedores", widgets: [
        { type: "chart", span: 8, kind: "hbar", title: "Ventas por vendedor", dim: "seller", measure: sum, format: "money" },
        { type: "chart", span: 4, kind: "bar", title: "Por día de la semana", dim: "weekday", measure: sum, format: "money", sort: "dim" },
      ] },
      { id: "detalle", title: "Detalle", widgets: [
        { type: "table", span: 12, title: "Líneas de venta", pageSize: 20, columns: [
          { key: "date", label: "Fecha", type: "date" }, { key: "order", label: "Pedido" }, { key: "branch", label: "Sucursal" },
          { key: "product", label: "Producto" }, { key: "seller", label: "Vendedor" },
          { key: "quantity", label: "Cant.", type: "number", format: "int" }, { key: "total", label: "Total", type: "money", format: "money2" },
        ] },
      ] },
    ],
  });
  window.__dashboard.mount();
  if (new URLSearchParams(location.search).has("drawer")) { document.body.classList.add("kit-no-motion"); window.__dashboard.openDrawer(true); } // for the phone screenshot
}

showIntake();
if (new URLSearchParams(location.search).has("sample")) loadSample();
