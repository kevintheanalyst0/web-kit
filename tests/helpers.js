import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
export const XLSX = require("../vendor/sheetjs/xlsx.full.min.js");

const SAMPLE_DIR = fileURLToPath(new URL("../../common/data/sample/", import.meta.url));
export const hasSample = existsSync(SAMPLE_DIR + "sales.csv");

export function sampleBuffer(name) {
  return readFileSync(SAMPLE_DIR + name);
}

/** Sales joined with product category/name and branch name, as plain records (what a service would build). */
export async function salesRecords() {
  const { parseBuffer, toRecords } = await import("../src/core/index.js");
  const load = (f) => toRecords(parseBuffer(sampleBuffer(f), f).tables[0]);
  const products = new Map(load("products.csv").map((p) => [p.product_id, p]));
  const branches = new Map(load("branches.csv").map((b) => [b.branch_id, b]));
  return load("sales.csv").map((s) => ({
    ...s,
    quantity: Number(s.quantity),
    total: Number(s.total),
    category: products.get(s.product_id).category,
    product: products.get(s.product_id).product_name,
    branch: branches.get(s.branch_id).branch_name,
  }));
}
