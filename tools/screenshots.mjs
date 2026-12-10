// Takes the demo screenshots (mobile and desktop) used to review the design and as demo assets.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./serve.mjs";
import { shot, freshProfile } from "./browse.mjs";
import { encodeState } from "../src/core/hashstate.js";

const out = fileURLToPath(new URL("../docs/screenshots/", import.meta.url));
mkdirSync(out, { recursive: true });
const profile = freshProfile();
const server = await startServer(4173);
const base = "http://127.0.0.1:4173/demo/index.html";
const hash = (state) => "#" + encodeState(state);

const views = [
  { name: "01-intake", url: base },
  { name: "02-resumen", url: `${base}?sample` },
  { name: "03-resumen-filtrado", url: `${base}?sample${hash({ page: "resumen", filters: [{ column: "branch", kind: "in", values: ["Zamora"] }, { column: "category", kind: "in", values: ["Bebidas", "Limpieza"] }] })}` },
  { name: "05-filtros-celular", url: `${base}?sample&drawer${hash({ page: "resumen", filters: [{ column: "category", kind: "in", values: ["Bebidas"] }] })}` },
  { name: "04-detalle", url: `${base}?sample${hash({ page: "detalle", filters: [{ column: "branch", kind: "in", values: ["Uruapan"] }] })}` },
];
const sizes = [{ tag: "desktop", width: 1280, height: 900, scale: 1 }, { tag: "mobile", width: 390, height: 844, scale: 2 }];

// Edge will not make a window narrower than about 500 px, so phone views render inside an iframe of the real width.
const frame = (url, w, h) => `http://127.0.0.1:4173/tools/device.html?w=${w}&h=${h}&src=${encodeURIComponent(url)}`;
for (const v of views) {
  for (const s of sizes) {
    const mobile = s.tag === "mobile";
    await shot({ url: mobile ? frame(v.url, s.width, s.height) : v.url, outFile: join(out, `${v.name}-${s.tag}.png`), width: mobile ? 500 : s.width, height: s.height, scale: s.scale, profile });
    console.log("shot", `${v.name}-${s.tag}.png`);
  }
}
server.close();
