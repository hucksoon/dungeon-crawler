// 겨울 로고 만들기 (dc#182): 게임 로고 img/logo.webp → img/logo-winter.webp (780×408, 같은 크기)
//   node tools/logo-winter.mjs
//   그리는 내용은 tools/logo-winter.js. 만든 결과는 저장소에 올리므로 게임에는 필요 없음
//   필요: playwright(전역 설치 → NODE_PATH)
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
const require = createRequire((process.env.NODE_PATH || "/usr/lib/node_modules") + "/");
const { chromium } = require("playwright");
const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const b = await chromium.launch(); const p = await b.newPage();
await p.addScriptTag({ content: fs.readFileSync(path.join(ROOT, "tools/logo-winter.js"), "utf8") });
const data = "data:image/webp;base64," + fs.readFileSync(path.join(ROOT, "img/logo.webp")).toString("base64");
const out = await p.evaluate(async (d) => {
  const big = await window.buildWinter(d);
  const i = new Image(); i.src = big; await i.decode();
  const c = document.createElement("canvas"); c.width = 780; c.height = 408; const x = c.getContext("2d");
  x.imageSmoothingQuality = "high"; x.drawImage(i, 0, 0, 780, 408);
  return c.toDataURL("image/webp", 0.9);
}, data);
await b.close();
fs.writeFileSync(path.join(ROOT, "img/logo-winter.webp"), Buffer.from(out.split(",")[1], "base64"));
console.log("img/logo-winter.webp");
