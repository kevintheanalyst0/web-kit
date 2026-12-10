// Copies the sample CSVs the demo needs from the sibling `common` repo (the single source of sample data).
import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const from = fileURLToPath(new URL("../../common/data/sample/", import.meta.url));
const to = fileURLToPath(new URL("../demo/data/", import.meta.url));
mkdirSync(to, { recursive: true });
for (const f of ["sales.csv", "products.csv", "branches.csv", "salespeople.csv"]) {
  if (!existsSync(join(from, f))) throw new Error(`Missing ${f} in repos/common/data/sample`);
  copyFileSync(join(from, f), join(to, f));
  console.log("copied", f);
}
