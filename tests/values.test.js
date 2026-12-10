import test from "node:test";
import assert from "node:assert/strict";
import { parseNumber, parseDate, dayToISO, isoToDay, weekStart, weekday, decodeText, parseCsv } from "../src/core/index.js";

test("parseNumber understands Mexican and common formats", () => {
  const cases = [
    ["1234.5", 1234.5], ["1,234.50", 1234.5], ["$1,234.50", 1234.5], ["MXN 1,234.50", 1234.5],
    ["1,234,567", 1234567], ["1.234.567", 1234567], ["12,5", 12.5], ["1.234,50", 1234.5],
    ["(123.00)", -123], ["-45", -45], ["45-", -45], ["12%", 0.12], ["  7 ", 7], [42, 42], ["0", 0],
    ["1 234,5", 1234.5],
  ];
  for (const [input, expected] of cases) assert.equal(parseNumber(input), expected, `input ${JSON.stringify(input)}`);
});

test("parseNumber rejects non-numbers", () => {
  for (const v of ["", "abc", "12abc", null, undefined, "O000001", "2026-11-15", true, NaN, Infinity]) {
    assert.equal(parseNumber(v), null, `input ${JSON.stringify(v)}`);
  }
});

test("parseDate handles ISO, day-first, month names and Excel serials", () => {
  const nov15 = isoToDay("2026-11-15");
  for (const v of ["2026-11-15", "2026/11/15", "15/11/2026", "15-11-2026", "15/11/26", "15 nov 2026", "15 de noviembre de 2026", "2026-11-15T10:30:00", "11/15/2026"]) {
    assert.equal(parseDate(v), nov15, `input ${v}`);
  }
  assert.equal(dayToISO(parseDate(new Date(2026, 10, 15))), "2026-11-15");
  assert.equal(dayToISO(parseDate(isoToDay("2026-12-31") + 25569)), "2026-12-31"); // Excel serial
});

test("parseDate is day-first when ambiguous and rejects invalid dates", () => {
  assert.equal(dayToISO(parseDate("03/04/2026")), "2026-04-03");
  for (const v of ["31/02/2026", "2026-13-01", "hola", "", null, "12345", 5]) assert.equal(parseDate(v), null, `input ${v}`);
});

test("week helpers are Monday-based", () => {
  const sunday = isoToDay("2026-11-15"); // a Sunday
  assert.equal(weekday(sunday), 6);
  assert.equal(dayToISO(weekStart(sunday)), "2026-11-09");
  assert.equal(weekday(isoToDay("2026-11-09")), 0);
});

test("parseCsv handles quotes, embedded newlines, escaped quotes, CRLF and delimiters", () => {
  const rows = parseCsv('a,b,c\r\n1,"x, y","say ""hi"""\r\n"line\nbreak",,3\r\n');
  assert.deepEqual(rows, [["a", "b", "c"], ["1", "x, y", 'say "hi"'], ["line\nbreak", "", "3"]]);
  assert.deepEqual(parseCsv("a;b\n1;2"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseCsv("a\tb\n1\t2"), [["a", "b"], ["1", "2"]]);
});

test("decodeText falls back to Windows-1252", () => {
  assert.equal(decodeText(new TextEncoder().encode("﻿Año")), "Año");
  assert.equal(decodeText(Uint8Array.from([0x41, 0xf1, 0x6f])), "Año"); // latin1 bytes
});
