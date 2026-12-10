import test from "node:test";
import assert from "node:assert/strict";
import { parseBuffer, toDataset, toRecords, matchColumns, toCsv, toXlsx, IntakeError } from "../src/core/index.js";
import { XLSX, hasSample, sampleBuffer } from "./helpers.js";

const skip = !hasSample && "sample data from repos/common is not present";

test("sample sales CSV is read with the right types", { skip }, () => {
  const { tables } = parseBuffer(sampleBuffer("sales.csv"), "sales.csv");
  const t = tables[0];
  assert.equal(t.rows.length, 8657);
  const { schema } = toDataset(t);
  const type = Object.fromEntries(schema.map((c) => [c.name, c.type]));
  assert.equal(type.date, "date");
  assert.equal(type.quantity, "number");
  assert.equal(type.total, "number");
  assert.equal(type.order_id, "text");
  assert.equal(type.branch_id, "text");
});

test("Excel round trip keeps values and types", { skip }, () => {
  const t = parseBuffer(sampleBuffer("customers.csv"), "customers.csv").tables[0];
  const records = toRecords(t).slice(0, 40);
  const columns = t.headers.map((h) => ({ key: h, label: h }));
  const bytes = toXlsx({ XLSX, sheetName: "Clientes", columns, rows: records });
  const back = parseBuffer(bytes, "clientes.xlsx", { XLSX });
  assert.equal(back.tables[0].name, "Clientes");
  assert.equal(back.tables[0].rows.length, 40);
  assert.deepEqual(toRecords(back.tables[0])[0], { ...records[0], credit_days: records[0].credit_days });
});

test("Excel dates arrive as real dates", () => {
  const ws = XLSX.utils.aoa_to_sheet([["fecha", "monto"], [new Date(2026, 10, 15), 100], [new Date(2026, 10, 16), 250]], { cellDates: true });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Hoja1");
  const bytes = new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
  const { tables } = parseBuffer(bytes, "x.xlsx", { XLSX });
  const { schema } = toDataset(tables[0]);
  assert.equal(schema[0].type, "date");
  assert.equal(schema[1].type, "number");
});

test("bad files give clear Spanish errors", () => {
  assert.throws(() => parseBuffer(new Uint8Array([1, 2, 3]), "foto.png"), (e) => e instanceof IntakeError && e.code === "UNSUPPORTED" && /no es compatible/.test(e.message));
  assert.throws(() => parseBuffer(new TextEncoder().encode("\n\n"), "vacio.csv"), (e) => e.code === "EMPTY");
  assert.throws(() => parseBuffer(new Uint8Array([9, 9, 9, 9]), "roto.xlsx", { XLSX }), (e) => e.code === "CORRUPT");
  assert.throws(() => parseBuffer(new Uint8Array([1]), "x.xlsx"), (e) => e.code === "NO_EXCEL_SUPPORT");
});

test("messy headers are cleaned and duplicates made unique", () => {
  const csv = "Fecha ,Monto,Monto,\n2026-11-15,1,2,3\n";
  const t = parseBuffer(new TextEncoder().encode(csv), "a.csv").tables[0];
  assert.deepEqual(t.headers, ["Fecha", "Monto", "Monto (2)", "Columna 4"]);
});

test("leading-zero codes and long digit strings stay text", () => {
  const csv = "codigo,telefono,cantidad\n00123,4432320491,5\n00456,4433128107,7\n";
  const { schema } = toDataset(parseBuffer(new TextEncoder().encode(csv), "a.csv").tables[0]);
  assert.deepEqual(schema.map((c) => c.type), ["text", "text", "number"]);
});

test("matchColumns maps flexible header names and reports what is missing", () => {
  const headers = ["Fecha de venta", "Sucursal", "Total"];
  const { mapping, missing } = matchColumns(headers, [
    { key: "date", label: "Fecha", aliases: ["Fecha de venta", "date"] },
    { key: "branch", label: "Sucursal" },
    { key: "amount", label: "Importe", aliases: ["Total", "monto"] },
    { key: "seller", label: "Vendedor" },
  ]);
  assert.deepEqual(mapping, { date: "Fecha de venta", branch: "Sucursal", amount: "Total" });
  assert.deepEqual(missing, ["Vendedor"]);
});

test("CSV export quotes properly and starts with a BOM", () => {
  const out = toCsv([{ key: "a", label: "Nombre" }, { key: "b", label: "Nota" }], [{ a: "Ana, Pérez", b: 'dijo "hola"' }, { a: "Luis", b: null }]);
  assert.equal(out, '﻿Nombre,Nota\r\n"Ana, Pérez","dijo ""hola"""\r\nLuis,\r\n');
});
