// 블로그용 게임 화면 캡처: 저장소의 게임을 브라우저로 띄워 장면마다 찍어 blog/images/에 저장
//   node tools/blog-shots.mjs            # 전부
//   node tools/blog-shots.mjs lobby shop # 이름에 들어간 장면만
// 필요: playwright(전역 설치 → NODE_PATH), Chromium(경로가 다르면 CHROMIUM_PATH)
// 서버 없이 찍음: 랭킹·상점·상자 결과는 가짜 응답. 이름은 게스트·가린 값만 써서 개인정보가 들어가지 않게
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { goDoor } from "../test/town.mjs";   // 마을(옆에서 보는 로비) 문까지 걸어가 ↑
const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = process.env.SHOTS_OUT || path.join(REPO, "blog/images");   // SHOTS_OUT: 다른 곳에 찍어 보기

const require = createRequire((process.env.NODE_PATH || "/usr/lib/node_modules") + "/");
const { chromium } = require("playwright");
const local = createRequire(import.meta.url);
const I = local(path.join(REPO, "items.js")), M = local(path.join(REPO, "monsters.js")), BL = local(path.join(REPO, "blessings.js"));
const ORIGIN = "https://game.apacimtest.com/", API = "https://api.test/api.php", STORE = "https://store.xsolla.com/api/v2/project/317991";
const SKN = createRequire(import.meta.url)("../skins.js"); globalThis.__SK = SKN.IDS;   // 스킬 스킨 (dc#172)
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const only = process.argv.slice(2);

// ---- 게임 상태 만들기 ----
const MAP_W = 32, MAP_H = 24;
const baseMap = () => Array.from({ length: MAP_H }, (_, y) => Array.from({ length: MAP_W }, (_, x) => (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1 ? 0 : 1)));
const level = (d, rid, z, enemies = [], extra = {}) => { const m = baseMap(); m[12][20] = 2; return JSON.stringify({ rid, d, z, turn: 1, map: m.map(r => r.join("")).join(""), seen: "1".repeat(MAP_W * MAP_H), px: 10, py: 12, shop: null, enemies, items: [], ...extra }); };
const gear = (lvl, src = "golden", tag = "blog") => I.SLOTS.map((s, i) => { for (let k = 0; k < 400; k++) { const it = I.generate(`${tag}|${s}|${i}|${k}`, src, lvl); if (it.slot === s && ["legendary", "set", "epic"].includes(it.rarity)) return it; } return I.generate(`${tag}|${s}`, src, lvl); });
const equipOf = (its) => { const e = Object.fromEntries(I.SLOTS.map(s => [s, null])); for (const it of its) if (it.slot in e && !e[it.slot]) e[it.slot] = { ...it, enh: 6 }; return e; };
const inv = (equip, bag = []) => JSON.stringify({ bag, equip: equipOf(equip), log: [], stones: 12 });
const save = (d, rid, run = {}, extra = {}) => JSON.stringify({ v: 1, f50: 1, season: 4, best: Math.max(d, 40), clr: 1, nb: 50, nclr: 1, hb: 20, ...extra, run: { d, hp: 900, mh: 1200, a: 60, g: 18500, l: 42, x: 0, xn: 1e9, rid, k: 120, pp: 0, ...run } });
const mob = (id, x, y, extra = {}) => { const m = M.MONSTERS.find(q => q.id === id) || M.MONSTERS[0]; return { id: m.id, name: m.name, ch: m.ch, color: m.color, hp: 50, maxHp: 50, atk: 3, def: 1, xp: 3, x, y, ...extra }; };
const NOTICES = ["rl_notice_v4", "rl_notice_75", "rl_notice_1021g", "rl_notice_1021h", "rl_notice_1021i", "rl_notice_1021j", "rl_notice_1022a", "rl_notice_1022b", "rl_notice_1023a", "rl_notice_1023b", "rl_notice_1023c", "rl_notice_1023d", "rl_notice_1025a"];

// ---- 가짜 서버 ----
function rankingRows() {
  // 예시 화면: 실제 사람처럼 보이지 않게 모두 게스트 번호로
  const names = ["게스트 #3fa2c1", "게스트 #a81d05", "게스트 #9b07de", "게스트 #c4e690", "게스트 #51c8a0", "게스트 #7f2b3e", "게스트 #e2d417", "게스트 #07ab9c"];
  return names.map((name, i) => { const it = I.generate(`blogrank|${i}`, "golden", 70 - i * 6);
    return { rank: i + 1, id: `b${i}`.padEnd(16, "0"), name, guest: name.startsWith("게스트"), stage: 51 - i * 5, bought: false, itemBought: false, revived: i === 1 || i === 4, item: { rarity: it.rarity, enh: 10 - i, lvl: it.lvl, name: I.itemName(it), ref: null } }; });
}
// 블로그용 무료 선물 (dc#183): 아직 없는 펫 3마리 — 한 칸은 보스·네임드, 두 칸은 일반 몬스터 (서버 bonus_pets와 같은 모양)
// 펫을 모두 모은 로그인 계정 (dc#184): 캐시 카드 하나
let giftCash = false;
function giftOffers() {
  if (giftCash) return [{ cash: 2 }];
  return [{ key: "gumiho", g: "legend", src: "named" }, { key: "phoenix", g: "rare", src: "elite" }, { key: "wolf", g: "epic", src: "elite" }];
}
const json = (r, o, status = 200) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, body: JSON.stringify(o) });

// WebGL (3D 화면, dc#109)도 헤드리스에서 그려지게 SwiftShader
const browser = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
// dsf: 화면 배율 (1.6이면 게임 캔버스가 실제 픽셀 그대로 찍힘)
// touch: 휴대폰처럼 (터치 화면 → 터치 버튼이 보임)
async function open({ file = "", seed = {}, scene = "dungeon", lang = "ko", api = false, viewport = { width: 1100, height: 800 }, loggedIn = false, dsf = 1, touch = false, others = null, staff = false, portal = false, evPatch = (d) => d }) {
  const dev = "blogshot-device-1";
  const ctx = await browser.newContext({ viewport, locale: lang === "ko" ? "ko-KR" : lang === "ja" ? "ja-JP" : "en-US", deviceScaleFactor: dsf, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", e => errors.push(e.message)); page.on("dialog", d => d.accept());
  await ctx.route(ORIGIN + "**", r => { const f = new URL(r.request().url()).pathname.slice(1) || "index.html";
    if (f === "ranking-config.js") return r.fulfill({ contentType: "text/javascript", body: `window.RANKING_API = ${JSON.stringify(api ? API : "")};` });
    const p = path.join(REPO, f); if (!fs.existsSync(p)) return r.fulfill({ status: 404, body: "" });
    r.fulfill({ contentType: f.endsWith(".js") ? "text/javascript" : f.endsWith(".css") ? "text/css" : f.endsWith(".webp") ? "image/webp" : f.endsWith(".png") ? "image/png" : "text/html", body: fs.readFileSync(p) }); });
  await ctx.route("https://api.test/**", r => { const u = new URL(r.request().url()), route = u.searchParams.get("r");
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    if (route === "ranking") return json(r, { type: u.searchParams.get("type") || "stage", season: "v4", seasonName: "정식 v1", current: true, total: 8, updatedAt: Date.now(), rows: rankingRows() });
    // others: 마을에 함께 있는 사람 (게스트 번호만)
    // staff: 운영자 기기만 들어가는 곳(점프 던전, dc#96)을 찍을 때. 화면에는 운영자 표시가 나오지 않게 장면만
    if (route === "lobby" && staff) return json(r, { me: { id: "me".padEnd(16, "0"), name: "게스트 #b10950", unlimited: true }, players: [], mail: 0 });
    if (route === "lobby" && others) return json(r, { me: { id: "me".padEnd(16, "0"), name: "게스트 #b10950" }, players: others.map(([name, x, skins]) => ({ id: name.slice(-6).padEnd(16, "0"), name, scene: "lobby", x, y: 10, ...(skins ? { skins } : {}) })), mail: 0 });
    if (route === "geo") return json(r, { country: lang === "ja" ? "JP" : lang === "en" ? "US" : "KR" });
    // 무료 선물 (dc#105): 받을 수 있음 → 광고 → 헬 선물 (유니크 1 + 지옥의 세트 2)
    if (route === "bonus_status") return json(r, { hours: 3, ready: true, pending: null, nextAt: Date.now(), cash: { chance: 0.1, min: 1, max: 3, done: [1, 3] } });
    // 이벤트 (dc#130): 할로윈 기간, 호박 머리·사신의 낫을 가진 사람 (호박 사탕 4개)
    //   evPatch: 장면마다 바꿔 보기 (예: 첫날 오전 10시 전, dc#136)
    if (route === "event_status") return json(r, evPatch({ day: "2026-11-02", login: true, price: 6, sku: "event_coin", skins: ["pumpkin_head", "reaper_scythe"], balance: 4, earned: 16, claimed: false,
      event: { id: "halloween-2026", theme: "halloween", start: "2026-10-31", end: "2026-11-13", exchangeUntil: "2026-11-20", open: true, today: 1, skins: ["pumpkin_head", "reaper_scythe"] } }));
    if (route === "entry_status") return json(r, { day: "2026-10-28", free: 5, used: 0, left: 5, unlimited: false, ads: { entry: 30, revive: 1000, fee: 3, bonus: 8 }, adCaps: { entry: 30, revive: 1000, fee: 3, bonus: 8 }, adMinSeconds: 1 });
    if (route === "ad_start") return json(r, { ticket: "0".repeat(16), minSeconds: 1, left: 7 });
    if (route === "revive_ad") return json(r, { ok: true, day: "2026-10-28", free: 5, used: 0, left: 5, unlimited: false, ads: { entry: 30, revive: 999, fee: 3, bonus: 8 }, adCaps: { entry: 30, revive: 1000, fee: 3, bonus: 8 }, adMinSeconds: 1 });
    if (route === "bonus_open") return json(r, { hours: 3, ready: false, nextAt: null, cash: { chance: 0.1, min: 1, max: 3, done: [1, 3] }, pending: { id: "b10950b10950b109", tier: "pet", offers: giftOffers(), createdAt: Date.now() } });
    if (route === "box_order") return json(r, { ready: true, revoked: false, mail: 10, items: Array.from({ length: 10 }, (_, i) => { const it = I.generate(`box|o77001234|${i}`, "box", 40); return { seed: it.seed, src: "box", lvl: it.lvl, v: 4, r: it.r, enh: 0, id: it.id }; }) });
    return json(r, {}); });
  await ctx.route(STORE + "/**", r => { const p = new URL(r.request().url()).pathname.replace("/api/v2/project/317991", "");
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    if (p === "/items/virtual_currency/package") return json(r, { items: [["cash_10", 10, "0.99"], ["cash_55", 55, "4.99"], ["cash_120", 120, "9.99"]].map(([sku, n, usd], i) => ({ sku, name: `캐시 ${n}`, groups: [{ external_id: "cash_packs" }], price: { amount: usd, currency: "USD" }, content: [{ sku: "cash", quantity: n }], promotions: i ? [{ bonus: [{ sku: "cash", quantity: n / 11 | 0 }] }] : [] })) });
    if (p === "/items/virtual_items") return json(r, { items: (globalThis.__SK || []).map(sku => ({ sku, name: SKN.name(sku), description: SKN.desc(sku), groups: [{ external_id: "skill_skins" }], virtual_prices: [{ sku: "cash", amount: SKN.PRICE }] })) });   // dc#172: 스킬 스킨만 (장비 상자는 팔지 않음)
    if (p === "/user/virtual_currency_balance") return json(r, { items: [{ sku: "cash", amount: 500 }] });
    if (p === "/user/inventory/items") return json(r, { items: [] });
    if (/\/payment\/item\//.test(p)) return json(r, { order_id: 77001234 });
    return r.fulfill({ status: 204, headers: { "access-control-allow-origin": "*" } }); });
  await ctx.route("https://login.xsolla.com/**", r => json(r, []));
  await ctx.route(/googlesyndication|doubleclick|google-analytics|googletagmanager/, r => r.abort());
  // 구글 보상형 광고는 "광고 없음"이라고 답하는 가짜 → 5초 안내 화면 (막으면 광고 차단으로 보고 보상이 없음, dc#183)
  await ctx.route(/googlesyndication\.com\/pagead\/js\/adsbygoogle\.js/, r => r.fulfill({ contentType: "text/javascript", body: '(function(){function run(o){if(o&&o.type==="reward")setTimeout(function(){o.adBreakDone&&o.adBreakDone({breakStatus:"notReady"})},30)}var q=window.adsbygoogle||[];window.adsbygoogle={push:run};for(var i=0;i<q.length;i++)run(q[i])})();' }));
  const b64u = (s) => Buffer.from(s).toString("base64url");
  const auth = loggedIn ? JSON.stringify({ access: `${b64u('{"alg":"none"}')}.${b64u(JSON.stringify({ sub: "blog-shot-user", exp: 4e9 }))}.x`, refresh: "r", exp: Date.now() + 36e5 }) : null;
  // portal: 포털 빌드(dc#102)처럼 window.RL_PORTAL을 넣음 (광고는 바로 끝남)
  if (portal) await ctx.addInitScript(() => { window.RL_PORTAL = { name: "blog", loadingDone() {}, gameplay() {}, commercialBreak: async () => {}, rewardedBreak: async () => true }; });
  await ctx.addInitScript(([seed, dev, scene, N, lang, auth]) => { if (sessionStorage.getItem("seeded")) return; sessionStorage.setItem("seeded", 1); sessionStorage.setItem("rl_scene", scene);
    localStorage.setItem("rl_device_id", dev); for (const k of N) localStorage.setItem(`${k}:g:${dev}`, "1");
    localStorage.setItem("rl_game_lang", lang); localStorage.setItem("rl_lang", lang); if (auth) localStorage.setItem("rl_auth", auth);
    if (!("rl_3d" in seed)) localStorage.setItem("rl_3d", "0");
    if (!("rl_live" in seed)) localStorage.setItem("rl_live", "off");   // 실시간 2D(dc#157) 전 장면은 턴제로 (실시간 장면은 seed에 rl_live "1")   // 3D가 기본이 된 뒤(dc#111)에도 예전 장면은 2D로 (3D 장면은 seed에 rl_3d "1")
    // 정식 v2(dc#140) 전 장면은 축복 창·안내 창·자동 장비 없이 (v2 장면은 seed에 넣음)
    for (const [k, v] of [["rl_bless", "off"], ["rl_v2notice", "off"], ["rl_autogear", "0"], ["rl_market", "open"]]) if (!(k in seed)) localStorage.setItem(k, v);
    for (const [k, v] of Object.entries(seed)) localStorage.setItem(k.replace("DEV", dev), v); }, [seed, dev, scene, NOTICES, lang, auth]);
  await page.goto(ORIGIN + file); await sleep(900);
  return { ctx, page, errors };
}
// 게임이 실제로 만든 층을 쓰고, 지도를 모두 밝힌 뒤(탐험한 것처럼) 다시 불러옴. add: 플레이어 옆에 몬스터 넣기
async function explored(opts, { add = null, reveal = 1 } = {}) {
  const o = await open(opts);
  await o.page.keyboard.press("."); await sleep(300);   // 한 턴 쉬면 층이 저장됨
  await o.page.evaluate(([add, reveal]) => {
    const L = JSON.parse(localStorage.getItem("rl_level"));
    // 다 둘러본 것처럼: 바닥과 바닥 옆 벽만 (돌 속까지 벽으로 다 보이지 않게)
    const W = 32, open = (x, y) => x >= 0 && x < W && y >= 0 && y * W < L.map.length && L.map[y * W + x] !== "0";
    if (reveal) L.seen = Array.from(L.map, (_, i) => { const x = i % W, y = (i / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (open(x + dx, y + dy)) return "1"; return "0"; }).join("");
    if (add) for (const e of add) L.enemies.push({ ...e, x: L.px + e.dx, y: L.py + e.dy });
    localStorage.setItem("rl_level", JSON.stringify(L));
  }, [add, reveal]);
  await o.page.reload(); await sleep(900);
  return o;
}
// 3D 화면 (dc#109): 시작 자리에서 가장 길게 트인 쪽에 몬스터를 세우고 그쪽을 봄. 시간이 흐르니 몬스터가 다가옴
async function view3d(opts, mobs, { wait = 1200, reveal = false, map = "small" } = {}) {
  const o = await open({ ...opts, seed: { ...opts.seed, rl_3d: "1", rl_3dmap: map } });
  await o.page.waitForFunction(() => window.RLView3D?.ready && localStorage.getItem("rl_level"), null, { timeout: 15000 });   // 층이 저장될 때까지 (첫 턴)
  await o.page.evaluate(([mobs, reveal]) => {
    const L = JSON.parse(localStorage.getItem("rl_level")), W = 32, open = (x, y) => x > 0 && y > 0 && x < W - 1 && L.map[y * W + x] !== "0";
    // 지도 그림용: 시작 자리에서 가까운 곳(약 14칸)까지 둘러본 것처럼
    if (reveal) L.seen = Array.from(L.map, (_, i) => { const x = i % W, y = (i / W) | 0; if (Math.abs(x - L.px) + Math.abs(y - L.py) > 16) return L.seen[i]; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (open(x + dx, y + dy)) return "1"; return L.seen[i]; }).join("");
    let best = null;
    for (const [dx, dy, yaw] of [[0, -1, 0], [1, 0, Math.PI / 2], [0, 1, Math.PI], [-1, 0, -Math.PI / 2]]) {
      let n = 0; while (n < 10 && open(L.px + dx * (n + 1), L.py + dy * (n + 1))) n++;
      if (!best || n > best.n) best = { dx, dy, yaw, n };
    }
    const at = (m, i) => Math.max(1, Math.min(best.n - i, m.at || 3 + i));   // 벽 속에 서지 않게 트인 칸까지만
    L.enemies = mobs.map((m, i) => ({ ...m, x: L.px + best.dx * at(m, i), y: L.py + best.dy * at(m, i) }));
    L.items = [];
    localStorage.setItem("rl_level", JSON.stringify(L)); localStorage.setItem("blog_yaw", String(best.yaw));
  }, [mobs, reveal]);
  await o.page.reload();
  await o.page.waitForFunction(() => window.RLView3D?.ready, null, { timeout: 15000 });
  await o.page.waitForFunction(() => window.RLView3D.hands?.ready, null, { timeout: 15000 }).catch(() => {});   // 손에 든 3D 무기까지
  await o.page.evaluate(() => window.RLView3D.look(Number(localStorage.getItem("blog_yaw")), -0.05));
  await sleep(wait);
  return { ...o, shot: "#stage" };
}
// 저장된 층을 고치고 다시 불러옴 (넓은 지역은 층마다 크기가 달라 L.w를 씀, dc#143)
async function editLevel(page, fn, arg = null) {
  await page.evaluate(([src, arg]) => { const L = JSON.parse(localStorage.getItem("rl_level")); new Function("L", "arg", `(${src})(L, arg)`)(L, arg); localStorage.setItem("rl_level", JSON.stringify(L)); }, [fn.toString(), arg]);
  await page.reload(); await sleep(900);
}
// 몬스터를 하나만 남겨 바로 옆(바닥)에 HP 1로 세움 → 그쪽 방향 키를 돌려줌 (한 번 때리면 층의 마지막 몬스터가 쓰러짐)
async function lastFoe(page) {
  let key = "ArrowRight";
  await editLevel(page, (L) => {
    const dirs = [[1, 0, "ArrowRight"], [-1, 0, "ArrowLeft"], [0, 1, "ArrowDown"], [0, -1, "ArrowUp"]].filter(([dx, dy]) => L.map[(L.py + dy) * L.w + L.px + dx] === "1");
    const [dx, dy, k] = dirs[0];
    L.enemies = [{ ...L.enemies.find(e => e.kind !== "boss"), x: L.px + dx, y: L.py + dy, hp: 1, atk: 0, kind: "normal" }];
    L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 10 ? "1" : "0"; }).join("");
    localStorage.setItem("blog_dir", k);
  });
  key = await page.evaluate(() => localStorage.getItem("blog_dir")) || key;
  return key;
}
const press = async (page, keys, gap = 60) => { for (const k of keys) { await page.keyboard.press(k); await sleep(gap); } };

// 움직이는 그림 찍기: 페이지 안에서 keys([키, ms])를 누르며 캔버스를 every ms마다, 플레이어 주변 cols×rows칸만
// 플레이어 위치는 가까이 보기 시점(16×12칸, 지도 끝에서 멈춤, 한 칸 = 캔버스 64px)으로 계산
const record = (page, keys, ms, { cols = 7, rows = 5, every = 40 } = {}) => page.evaluate(([keys, ms, W, H, every]) => new Promise(done => {
  const out = [], t0 = performance.now();
  // "+키" 누르기 시작 · "-키" 떼기 (실시간 2D에서 누르고 있는 동안 걸음, dc#157) · 그 밖은 한 번 누름
  for (const [key, at] of keys) setTimeout(() => { const up = key[0] === "-", k = key.length > 1 && (key[0] === "+" || up) ? key.slice(1) : key; window.dispatchEvent(new KeyboardEvent(up ? "keyup" : "keydown", { key: k, bubbles: true })); }, at);
  const c = document.getElementById("game"), cut = document.createElement("canvas"); cut.width = W; cut.height = H;
  const L = JSON.parse(localStorage.getItem("rl_level")), cx = Math.max(0, Math.min(16, L.px + 0.5 - 8)), cy = Math.max(0, Math.min(12, L.py + 0.5 - 6));
  const sx = Math.max(0, Math.min(1024 - W, (L.px - cx + 0.5) * 64 - W / 2)), sy = Math.max(0, Math.min(768 - H, (L.py - cy + 0.5) * 64 - H / 2));
  const grab = () => { cut.getContext("2d").drawImage(c, sx, sy, W, H, 0, 0, W, H); out.push(cut.toDataURL()); if (performance.now() - t0 < ms) setTimeout(grab, every); else done(out); };
  grab();
}), [keys, ms, cols * 64, rows * 64, every]);

// 넓은 지역(dc#143)처럼 지도 크기가 달라도: 지금 내 캐릭터가 있는 화면 자리를 가운데로 잘라 찍음 (keys: [키, ms])
const recordMe = (page, keys, ms, { cols = 7, rows = 5, every = 40 } = {}) => page.evaluate(([keys, ms, W, H, every]) => new Promise(done => {
  const out = [], t0 = performance.now();
  // "+키" 누르기 시작 · "-키" 떼기 (실시간 2D에서 누르고 있는 동안 걸음, dc#157) · 그 밖은 한 번 누름
  for (const [key, at] of keys) setTimeout(() => { const up = key[0] === "-", k = key.length > 1 && (key[0] === "+" || up) ? key.slice(1) : key; window.dispatchEvent(new KeyboardEvent(up ? "keyup" : "keydown", { key: k, bubbles: true })); }, at);
  const c = document.getElementById("game"), cut = document.createElement("canvas"); cut.width = W; cut.height = H;
  const L = JSON.parse(localStorage.getItem("rl_level")), me = window.RLWalk.screenOf(L.px, L.py), r = c.getBoundingClientRect();
  const px = (me.x - r.left) / r.width * c.width, py = (me.y - r.top) / r.height * c.height;
  const sx = Math.max(0, Math.min(c.width - W, px - W / 2)), sy = Math.max(0, Math.min(c.height - H, py - H / 2));
  const grab = () => { cut.getContext("2d").drawImage(c, sx, sy, W, H, 0, 0, W, H); out.push(cut.toDataURL()); if (performance.now() - t0 < ms) setTimeout(grab, every); else done(out); };
  grab();
}), [keys, ms, cols * 64, rows * 64, every]);
// 시계를 멈추고 step ms씩 돌리며 한 장씩 (dc#159): 탄이 많아 그리기가 느려도 장면이 고르게 담김 (delay = step / 10)
// 게임 캔버스에서 내 캐릭터 둘레 W×H만 잘라 찍는 window.__grab (저장된 층의 내 자리 기준)
const setGrab = (page, cols, rows) => page.evaluate(([W, H]) => {
    const c = document.getElementById("game"), cut = document.createElement("canvas"); cut.width = W; cut.height = H;
    const L = JSON.parse(localStorage.getItem("rl_level")), me = window.RLWalk.screenOf(L.px, L.py), r = c.getBoundingClientRect();
    const px = (me.x - r.left) / r.width * c.width, py = (me.y - r.top) / r.height * c.height;
    const sx = Math.max(0, Math.min(c.width - W, px - W / 2)), sy = Math.max(0, Math.min(c.height - H, py - H / 2));
    window.__grab = () => { cut.getContext("2d").drawImage(c, sx, sy, W, H, 0, 0, W, H); return cut.toDataURL(); };
  }, [cols * 64, rows * 64]);
async function recordClock(page, keys, ms, { cols = 7, rows = 5, step = 80 } = {}) {
  await page.clock.install(); await page.clock.pauseAt(await page.evaluate(() => Date.now()) + 100);   // 조금 뒤 (바로 지금이면 "과거로 못 감" 오류가 날 때가 있음)
  await setGrab(page, cols, rows);
  const out = [], todo = [...keys];
  for (let t = 0; t <= ms; t += step) {
    while (todo.length && todo[0][1] <= t) { const [key] = todo.shift(), up = key[0] === "-", k = key.length > 1 && (key[0] === "+" || up) ? key.slice(1) : key;
      await page.evaluate(([up, k]) => window.dispatchEvent(new KeyboardEvent(up ? "keyup" : "keydown", { key: k, bubbles: true })), [up, k]); }
    await page.clock.runFor(step); out.push(await page.evaluate(() => window.__grab()));
  }
  return out;
}

// 부활 장면 (dc#162): 넓은 바닥 가운데에서 센 몬스터 넷에게 둘러싸임 (이 층 버티기는 이미 씀), 조금 떨어진 몬스터 셋
async function reviveYard() {
  const o = await open({ api: true, dsf: 1.4, seed: { rl_live: "off", rl_save: save(12, "blog-v21rev", { l: 12, hp: 40, mh: 400 }), "rl_inv:g:DEV": inv(g40.slice(0, 3)) } });
  await o.page.keyboard.press("."); await sleep(300);
  await editLevel(o.page, (L) => {
    const m = L.map.split(""), x0 = Math.max(5, Math.min(L.w - 6, L.px)), y0 = Math.max(4, Math.min(L.h - 5, L.py));
    for (let y = y0 - 3; y <= y0 + 3; y++) for (let x = x0 - 5; x <= x0 + 5; x++) m[y * L.w + x] = "1";
    L.map = m.join(""); L.px = x0; L.py = y0;
    const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
    const mk = (dx, dy, o = {}) => ({ ...base, kind: "normal", x: x0 + dx, y: y0 + dy, hp: 9999, maxHp: 9999, ranged: false, ready: false, smash: null, slow: 0, ...o });
    L.enemies = [mk(1, 0, { atk: 999 }), mk(-1, 0, { atk: 999 }), mk(0, 1, { atk: 999 }), mk(0, -1, { atk: 999 }), mk(4, 2, { atk: 1, slow: 99 }), mk(-4, -2, { atk: 1, slow: 99 }), mk(3, -3, { atk: 1, slow: 99 })];
    L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999, ls: 1 };
    L.seen = Array.from(m, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.abs(x - x0) <= 6 && Math.abs(y - y0) <= 4 ? "1" : "0"; }).join("");
  });
  return o;
}

// 나이트메어 기술 장면 (dc#168): 넓은 바닥 가운데의 나 + 기술을 쓰는 몬스터 하나 (mon(x0, y0) → 몬스터 값, dx·dy는 내 자리에서)
async function nmShot(mon) {
  const o = await open({ dsf: 1.4, seed: { rl_autogear: "1", rl_live: "off", rl_save: save(30, "blog-v25nm", { l: 30, hp: 99999, mh: 99999, bz: { normal: 30 } }), "rl_inv:g:DEV": inv(g40.slice(0, 3)) } });
  await o.page.keyboard.press("."); await sleep(300);
  await editLevel(o.page, (L, src) => {
    const m = L.map.split(""), x0 = Math.max(6, Math.min(L.w - 8, L.px)), y0 = Math.max(5, Math.min(L.h - 6, L.py));
    for (let y = y0 - 4; y <= y0 + 4; y++) for (let x = x0 - 6; x <= x0 + 7; x++) m[y * L.w + x] = "1";
    L.map = m.join(""); L.px = x0; L.py = y0;
    const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0], { dx, dy, ...o } = new Function(`return (${src})`)()(x0, y0);
    L.enemies = [{ ...base, kind: "normal", x: x0 + dx, y: y0 + dy, hp: 9999, maxHp: 9999, atk: 1, def: 0, ranged: false, ready: false, smash: null, slow: 0, ...o }];
    L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999, ls: 1 };
    L.seen = Array.from(m, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.abs(x - x0) <= 7 && Math.abs(y - y0) <= 5 ? "1" : "0"; }).join("");
  }, mon.toString());
  await sleep(400);
  return { ...o, shot: "#game" };
}

// ---- 장면: 이름, 설명(그림 아래 글), 찍기 ----
const g40 = gear(40), g90 = gear(90, "golden", "blognm"), g150 = gear(150, "golden", "bloghell");
// 겨울 이벤트 (dc#182) 서버 응답: 12/24, 산타 모자·지팡이 사탕을 가진 사용자 (o로 덮어씀)
const winterEv = (o = {}) => (d) => ({ ...d, day: "2026-12-24", skins: ["santa_hat", "candy_cane"], balance: 1, earned: 13, ...o,
  event: { id: "winter-2026", theme: "winter", start: "2026-12-21", end: "2027-01-03", exchangeUntil: "2027-01-10", open: true, today: 1, skins: ["santa_hat", "candy_cane"] } });
const SCENES = [
  ["dungeon", "던전 탐험 화면", async () => explored({ seed: { rl_save: save(6, "blog-d6", { hp: 160, mh: 210, a: 24, g: 340, l: 9 }), "rl_inv:g:DEV": inv(g40.slice(0, 3)) } })],
  ["inventory", "인벤토리와 장비", async () => { const o = await open({ seed: { rl_save: save(30, "blog-inv"), "rl_inv:g:DEV": inv(g40, gear(30, "drop", "blogbag").slice(0, 6)) } }); await press(o.page, ["i"]); await sleep(400); await o.page.locator(".slot, .equip-slot, [data-slot]").first().click().catch(() => {}); return o; }],
  ["mobile", "휴대폰 화면", async () => explored({ viewport: { width: 390, height: 844 }, seed: { rl_save: save(12, "blog-mobile", { hp: 240, mh: 330, a: 31, g: 820, l: 14 }), "rl_inv:g:DEV": inv(g40.slice(0, 4)) } })],
  ["ranking", "랭킹 페이지", async () => open({ file: "ranking.html", api: true })],
  // 정식 v1 (dc#98): 일반 던전 50층, 51 = 50층 완료
  ["ranking-v1", "랭킹: 정식 v1, 50층 완료 ✓", async () => open({ file: "ranking.html", api: true, dsf: 1.6 })],
  ["lobby", "여러 사람이 모이는 로비", async () => open({ scene: "lobby", seed: { rl_save: save(40, "blog-lobby"), "rl_inv:g:DEV": inv(g40) } })],
  ["nightmare", "나이트메어 던전", async () => explored({ seed: { rl_save: save(18, "blog-nm", { z: "nm", hp: 4200, mh: 5000 }), "rl_inv:g:DEV": inv(g90) } })],
  ["hell-named", "헬 던전 네임드 보스와의 전투", async () => { const o = await explored({ seed: { rl_save: save(10, "blog-hell", { z: "hell", hp: 21000, mh: 26000, a: 3000 }), "rl_inv:g:DEV": inv(g150) } }, { add: [{ dx: 1, dy: 0, ...M.makeNamedBoss(10), hp: 2e9, maxHp: 2e9, atk: 5 }] }); await press(o.page, [".", ".", ".", "."], 150); return o; }],
  ["fireset", "화염의 세트 5개를 모두 입은 능력치 화면", async () => {
    const fire = [4, 751, 1373, 1818, 2642].map(k => I.generate(`bfire|n20|k${k}`, "golden", 95));
    const o = await open({ seed: { rl_save: save(20, "blog-fire", { z: "nm", hp: 5000, mh: 6000 }), "rl_inv:g:DEV": inv([...fire, ...g90]) } });
    await press(o.page, ["i"]); await sleep(300);
    await o.page.locator('.inv-tab[data-tab="stats"]').click().catch(() => {}); await sleep(200);
    await o.page.locator("#inv-stats details summary, details summary").first().click().catch(() => {});
    return o; }],
  ["dex", "몬스터 도감", async () => { const seen = Object.fromEntries([...M.MONSTERS.slice(0, 30).map(m => m.id), ...M.BOSSES.map(b => b.id)].map(k => [k, true])); const o = await open({ seed: { rl_save: save(30, "blog-dex"), "rl_dex:g:DEV": JSON.stringify({ seen, kills: Object.fromEntries(Object.keys(seen).map((k, i) => [k, 3 + i * 7])) }) } }); await press(o.page, ["b"]); return o; }],
  ["guide", "추천 장비 탭", async () => { const o = await open({ seed: { rl_save: save(30, "blog-guide"), "rl_inv:g:DEV": inv(g40) } }); await press(o.page, ["i"]); await sleep(300); await o.page.locator('.inv-tab[data-tab="guide"]').click().catch(() => {}); await sleep(300); await o.page.locator(".guide-tier").nth(2).click().catch(() => {}); return o; }],
  ["builds", "최고 조합 페이지", async () => open({ file: "builds.html" })],
  // 3D 화면 (dc#109): 다크앤다커처럼 1인칭, 횃불만 비추는 어두운 던전. 몬스터가 다가오고, 손에 든 무기로 휘두름
  ["view3d-dungeon", "3D 화면: 횃불 하나로 비추는 어두운 던전, 몬스터가 먼저 다가와요", async () => view3d({ seed: { rl_save: save(12, "blog-3d1", { hp: 2000, mh: 2000, a: 120 }), "rl_inv:g:DEV": inv(g40) } },
    [{ ...M.makeMonster(M.MONSTERS.find(m => m.id === "orc"), "elite", 12), hp: 1e6, maxHp: 1e6, at: 4 }, { ...M.makeMonster(M.MONSTERS.find(m => m.id === "skeleton"), "normal", 12), hp: 1e6, maxHp: 1e6, at: 6 }], { wait: 900, reveal: true })],
  ["view3d-fight", "3D 화면: 붙은 몬스터를 휘둘러 공격, 맞으면 화면 가장자리가 붉게", async () => { const o = await view3d({ seed: { rl_save: save(12, "blog-3d2", { hp: 2000, mh: 2000, a: 120 }), "rl_inv:g:DEV": inv(g40) } },
    [{ ...M.makeMonster(M.MONSTERS.find(m => m.id === "orc"), "elite", 12), hp: 6000, maxHp: 6000, atk: 40, at: 2 }], { wait: 1400 });
    await o.page.keyboard.press("Space"); await sleep(140); return { ...o, nowait: true }; }],
  ["view3d-map", "3D 화면에 겹쳐 보는 지도: Tab으로 작게 → 크게 → 끄기", async () => view3d({ seed: { rl_save: save(12, "blog-3dm", { hp: 2000, mh: 2000, a: 120 }), "rl_inv:g:DEV": inv(g40) } },
    [{ ...M.makeMonster(M.MONSTERS.find(m => m.id === "orc"), "elite", 12), hp: 1e6, maxHp: 1e6, at: 4 }], { wait: 700, reveal: true, map: "big" })],
  // 손에 든 장비 (dc#111): 번개 피해가 붙은 장검(노란 빛)과 방패. 때리면 번개가 튀고 숫자도 번개 색
  ["view3d-elem", "3D 화면: 속성 무기는 그 색으로 빛나고, 때리면 불꽃·얼음 조각·전기가 튀어요", async () => {
    const pick = (pred) => { for (let i = 0; i < 20000; i++) { const it = I.generate(`blog3d|n10|k${i}`, "boss", 90); if (pred(it)) return it; } };
    const w = pick(it => it.slot === "weapon" && it.lines.some(([k]) => k === "boltDmg")), sh = pick(it => it.type === "shield");
    const o = await view3d({ seed: { rl_save: save(12, "blog-3de", { hp: 2000, mh: 2000, a: 300 }), "rl_inv:g:DEV": JSON.stringify({ bag: [], equip: { ...Object.fromEntries(I.EQUIP_SLOTS.map(s => [s, null])), weapon: w, offhand: sh }, log: [], stones: 0 }) } },
      [{ ...M.makeMonster(M.MONSTERS.find(m => m.id === "orc"), "elite", 12), hp: 1e6, maxHp: 1e6, atk: 1, at: 1 }, { ...M.makeMonster(M.MONSTERS.find(m => m.id === "skeleton"), "normal", 12), hp: 1e6, maxHp: 1e6, at: 2, burn: { at: 1, left: 99, dmg: 1 } }], { wait: 500 });
    await o.page.keyboard.press("Space"); await sleep(90); return { ...o, nowait: true }; }],
  ["view3d-block", "3D 화면: 방패로 막으면 방패를 들어 올려요", async () => {
    const pick = (pred) => { for (let i = 0; i < 20000; i++) { const it = I.generate(`blog3d|n10|k${i}`, "boss", 90); if (pred(it)) return it; } };
    const w = pick(it => it.slot === "weapon" && it.type === "axe"), sh = pick(it => it.type === "shield");
    const o = await view3d({ seed: { rl_save: save(12, "blog-3db", { hp: 2000, mh: 2000, a: 120 }), "rl_inv:g:DEV": JSON.stringify({ bag: [], equip: { ...Object.fromEntries(I.EQUIP_SLOTS.map(s => [s, null])), weapon: w, offhand: sh }, log: [], stones: 0 }) } },
      [{ ...M.makeMonster(M.MONSTERS.find(m => m.id === "skeleton"), "elite", 12), hp: 1e6, maxHp: 1e6, atk: 1, at: 1 }], { wait: 400 });
    await o.page.evaluate(() => window.RLView3D.fx("block")); await sleep(200); return { ...o, nowait: true }; }],
  ["view3d-hell", "3D 화면: 헬 던전은 붉은 빛", async () => view3d({ seed: { rl_save: save(10, "blog-3dh", { z: "hell", hp: 21000, mh: 26000, a: 3000 }), "rl_inv:g:DEV": inv(g150) } },
    [{ ...M.makeNamedBoss(10), hp: 2e9, maxHp: 2e9, atk: 5, at: 4 }], { wait: 700 })],
  // 턴 0.5초·알아채는 거리 5칸 (dc#115): 5칸 앞에 선 해골이 알아채고 다가오는 중
  ["view3d-chase", "3D 화면: 5칸 안에 들어오면 몬스터가 알아채고 다가와요", async () => view3d({ seed: { rl_save: save(12, "blog-3dc", { hp: 2000, mh: 2000, a: 120 }), "rl_inv:g:DEV": inv(g40) } },
    [{ ...M.makeMonster(M.MONSTERS.find(m => m.id === "skeleton"), "elite", 12), hp: 1e6, maxHp: 1e6, at: 5 }], { wait: 0 })],
  // 끝이 없는 구멍 (dc#124): 마을 웨이포인트 맨 아래 버튼, 구멍 2층의 네임드 2마리 (불가사리 + 구미호)
  ["abyss-wp", "마을 웨이포인트 맨 아래에 생긴 끝이 없는 구멍 (헬을 완료하면 열려요)", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: { rl_save: save(30, "blog-abwp", {}, { hb: 51, hclr: 1 }), "rl_inv:g:DEV": inv(g150) } });
    await goDoor(o.page, "waypoint"); await sleep(300);
    return { ...o, shot: "#wp-modal .modal" }; }],
  // Lv 옆 경험치 % (dc#139): 화면 위 능력치 줄, 레벨 보너스는 인벤토리 [능력치]에
  ["level-xp", "Lv 옆 숫자는 다음 레벨까지 경험치 % (100%가 되면 레벨 업)", async () => {
    const o = await open({ dsf: 1.6, seed: { rl_save: save(12, "blog-lvxp", { l: 39, x: 40394602, xn: 46727380, hp: 1200, mh: 1200 }), "rl_inv:g:DEV": inv(g40) } });
    return { ...o, shot: "#stats" }; }],
  ["level-bonus", "인벤토리 능력치 탭: 레벨 39 보너스 +76% (레벨마다 +2%)", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(12, "blog-lvb", { l: 39, x: 40394602, xn: 46727380, hp: 1200, mh: 1200 }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("i"); await sleep(400);
    await o.page.locator('.inv-tab[data-tab="stats"]').click().catch(() => {}); await sleep(400);
    return { ...o, shot: "#inv-summary" }; }],
  // 구멍 경험치 150배 (dc#138): 웨이포인트로 구멍 1층에 들어가면 기록 창에 안내
  ["abyss-xp", "끝이 없는 구멍에 들어가면: 장비·골드 대신 경험치를 150배", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: { rl_save: save(30, "blog-abxp", {}, { hb: 51, hclr: 1 }), "rl_inv:g:DEV": inv(g150) } });
    await goDoor(o.page, "waypoint"); await sleep(300);
    await o.page.locator("#wp-abyss").click(); await sleep(1200);
    return { ...o, shot: "#log" }; }],
  ["abyss-floor", "끝이 없는 구멍 2층: 불가사리와 구미호가 함께 계단을 지켜요", async () => { const o = await explored({ dsf: 1.6, seed: { rl_save: save(2, "blog-ab2", { z: "abyss", hp: 90000, mh: 90000, a: 3000 }, { hb: 51, hclr: 1, ab: 2 }), "rl_inv:g:DEV": inv(g150) } },
    { add: [{ dx: 1, dy: 0, ...M.makeAbyssNamed(10, 2), hp: 2e9, maxHp: 2e9, atk: 5 }, { dx: -1, dy: 1, ...M.makeAbyssNamed(20, 2), hp: 2e9, maxHp: 2e9, atk: 5 }] }); await press(o.page, [".", "."], 150); return { ...o, shot: "#game" }; }],
  // 할로윈 이벤트 (dc#130): 마을(주황 보름달·박쥐·잭오랜턴, 호박 머리에 사신의 낫), 3D 던전의 마녀 모자 몬스터, 상점의 이벤트 칸
  ["halloween-lobby", "할로윈 마을: 주황 보름달과 박쥐, 길가의 잭오랜턴. 호박 머리와 사신의 낫을 쓴 모습", async () => {
    const o = await open({ file: "?event=halloween", scene: "lobby", api: true, dsf: 1.6, seed: { rl_save: save(30, "blog-hw"), "rl_inv:g:DEV": inv(g40), rl_skin_wear: JSON.stringify({ head: "pumpkin_head", weapon: "reaper_scythe" }) },
      others: [["게스트 #3fa2c1", 24], ["게스트 #9b07de", 33]] });
    await o.page.waitForFunction(() => !document.getElementById("event-banner").hidden, null, { timeout: 5000 }).catch(() => {}); await sleep(600);
    return { ...o, shot: "#stage" }; }],
  // 블로그 글 양옆 세로 광고 (dc#135): PC 폭에서 글 양쪽 칸에 160×600 (광고는 막고 자리만 표시)
  ["blog-rails", "PC에서 본 블로그 글: 양옆에 세로 광고 자리(160×600)가 생기고, 글을 내려도 따라와요", async () => {
    const o = await open({ file: "blog/2026-10-30.html", viewport: { width: 1440, height: 820 } });
    await o.page.addStyleTag({ content: '.rail-ad ins { background: #1d2030; outline: 2px dashed #ffcf5c; text-decoration: none; } .rail-ad ins::after { content: "광고 160×600"; display: block; padding-top: 280px; text-align: center; color: #ffcf5c; font: bold 14px "Courier New", monospace; }' });
    await o.page.evaluate(() => scrollTo(0, 1600)); await sleep(300);
    return o; }],
  ["blog-feed", "블로그 글 목록: 글 카드 사이에 인피드 광고 자리가 생겼어요", async () => {
    const o = await open({ file: "blog/index.html", viewport: { width: 900, height: 900 } });
    await o.page.addStyleTag({ content: '.feed-ad ins { background: #1d2030; outline: 2px dashed #ffcf5c; min-height: 110px; } .feed-ad ins::after { content: "광고 (인피드)"; display: block; padding-top: 46px; text-align: center; color: #ffcf5c; font: bold 14px monospace; }' });
    await o.page.evaluate(() => { const ad = document.querySelector(".feed-ad"); scrollTo(0, ad.getBoundingClientRect().top + scrollY - 420); }); await sleep(300);
    return o; }],
  // 웹샵 (dc#134): apacimtest.com 첫 화면의 "지금 플레이" 옆 웹샵 버튼, 웹샵 상품 그림 (img/shop-items, 웹샵 자체는 xsolla.site라 여기서 찍지 않음)
  ["home-webshop", "apacimtest.com 첫 화면: 지금 플레이 옆에 생긴 웹샵 버튼", async () => {
    const o = await open({ file: "site/index.html", viewport: { width: 760, height: 420 }, dsf: 2 }); return { ...o, shot: "header" }; }],
  ["webshop-items", "웹샵 상품 그림: 캐시 묶음, 장비 상자, 고대 유니크 선택 상자", async () => {
    const o = await open({ file: "site/index.html", viewport: { width: 900, height: 500 }, dsf: 1.5 });
    await o.page.evaluate(() => {
      const items = [["cash_10", "캐시 10"], ["cash_50", "캐시 50"], ["cash_100", "캐시 100"], ["cash_200", "캐시 200"], ["box_equipment_1", "장비 상자 1회"], ["box_equipment_10", "장비 상자 10회"], ["box_equipment_50", "장비 상자 50회"], ["ancient_unique_box", "고대 유니크 선택 상자"]];
      document.body.innerHTML = `<div id="grid" style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;padding:16px;background:#0d0e14">${items.map(([sku, name]) =>
        `<figure style="margin:0;padding:10px;background:#16181f;border:1px solid #2a2d3a;border-radius:10px;text-align:center"><img src="/img/shop-items/${sku}.png" style="width:120px;height:120px;image-rendering:pixelated"><figcaption style="margin-top:6px;color:#cdd3de;font-size:14px">${name}</figcaption></figure>`).join("")}</div>`;
    });
    await o.page.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth));
    return { ...o, shot: "#grid" }; }],
  // 할로윈 로고 (dc#133): 기간에는 img/logo-halloween.webp
  ["halloween-logo", "할로윈 기간의 게임 로고: 호박색 글자에 초록 점액, O 자리에 잭오랜턴, 마녀 모자와 보름달·박쥐", async () => {
    const o = await open({ file: "?event=halloween", scene: "lobby", dsf: 2, seed: { rl_save: save(30, "blog-hwlogo") } });
    await o.page.waitForFunction(() => { const i = document.querySelector("h1.logo img"); return /logo-halloween/.test(i.src) && i.complete && i.naturalWidth; }, null, { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "h1.logo" }; }],
  // 첫날 0시~10시 (dc#136): 받기는 오전 10시부터 (상점을 열기만 해서는 받지 않음)
  ["halloween-morning", "할로윈 첫날 오전 10시 전의 상점: \"오전 10시부터 받을 수 있어요\"", async () => {
    const o = await open({ file: "shop.html#event", api: true, loggedIn: true, evPatch: (d) => ({ ...d, day: "2026-10-30", skins: [], balance: 0, earned: 0, event: { ...d.event, open: false, today: 0 } }) });
    await o.page.locator("#event-cards .card").nth(3).waitFor({ timeout: 8000 }).catch(() => {}); return { ...o, shot: "#event-sec" }; }],
  // 스킨은 다른 사람에게도 (dc#137): 마을의 다른 사람이 쓰고 있는 호박 머리·사신의 낫
  ["skins-others", "마을에서 다른 사람이 쓰고 있는 스킨도 보여요 (호박 머리·사신의 낫)", async () => {
    const o = await open({ file: "?event=halloween", scene: "lobby", api: true, dsf: 1.6, seed: { rl_save: save(30, "blog-skins"), "rl_inv:g:DEV": inv(g40), rl_skin_wear: JSON.stringify({ head: "pumpkin_head" }) },
      others: [["게스트 #3fa2c1", 27, ["pumpkin_head", "reaper_scythe"]], ["게스트 #9b07de", 34, ["reaper_scythe"]], ["게스트 #51c0aa", 37]] });
    await o.page.waitForFunction(() => !document.getElementById("event-banner").hidden, null, { timeout: 5000 }).catch(() => {}); await sleep(1500);
    return { ...o, shot: "#stage" }; }],
  ["halloween-3d", "할로윈 기간에는 던전 몬스터도 마녀 모자를 써요 (손에는 사신의 낫)", async () => view3d({ file: "?event=halloween", api: true, seed: { rl_save: save(12, "blog-hw3d", { hp: 2000, mh: 2000, a: 120 }), "rl_inv:g:DEV": inv(g40.filter(it => it.slot !== "offhand")), rl_skin_wear: JSON.stringify({ weapon: "reaper_scythe" }) } },
    [{ ...M.makeMonster(M.MONSTERS.find(m => m.id === "skeleton"), "normal", 12), hp: 1e6, maxHp: 1e6, atk: 1, at: 2 }, { ...M.makeMonster(M.MONSTERS.find(m => m.id === "orc"), "elite", 12), hp: 1e6, maxHp: 1e6, atk: 1, at: 4 }], { wait: 300 })],
  ["halloween-shop", "상점의 할로윈 이벤트 칸: 매일 무료 호박 사탕, 6개로 스킨, 남은 사탕은 캐시로", async () => {
    const o = await open({ file: "shop.html#event", api: true, loggedIn: true }); await o.page.locator("#event-cards .card").nth(3).waitFor({ timeout: 8000 }).catch(() => {}); return { ...o, shot: "#event-sec" }; }],
  // 겨울 이벤트 (dc#182): 눈 내리는 마을(크리스마스트리·눈 덮인 지붕), 산타 모자·지팡이 사탕, 겨울 로고, 상점의 겨울 칸, 3D 지팡이 사탕
  ["winter-lobby", "겨울 마을: 눈이 내리고 지붕과 산에 눈이 쌓였어요. 길가의 크리스마스트리, 산타 모자와 지팡이 사탕을 든 모습", async () => {
    const o = await open({ file: "?event=winter", scene: "lobby", api: true, dsf: 1.6, evPatch: winterEv(), seed: { rl_save: save(30, "blog-winter"), "rl_inv:g:DEV": inv(g40), rl_skin_wear: JSON.stringify({ head: "santa_hat", weapon: "candy_cane" }) },
      others: [["게스트 #3fa2c1", 24, ["santa_hat"]], ["게스트 #9b07de", 33, ["santa_hat", "candy_cane"]]] });
    await o.page.waitForFunction(() => !document.getElementById("event-banner").hidden, null, { timeout: 5000 }).catch(() => {}); await sleep(1500);
    return { ...o, shot: "#stage" }; }],
  ["winter-logo", "겨울 기간의 게임 로고: 글자 위에 쌓인 눈과 고드름, D 위 산타 모자, 눈사람과 선물 상자", async () => {
    const o = await open({ file: "?event=winter", scene: "lobby", dsf: 2, seed: { rl_save: save(30, "blog-wlogo") } });
    await o.page.waitForFunction(() => { const i = document.querySelector("h1.logo img"); return /logo-winter/.test(i.src) && i.complete && i.naturalWidth; }, null, { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "h1.logo" }; }],
  ["winter-shop", "상점의 겨울 이벤트 칸: 매일 무료 눈꽃 결정, 6개로 산타 모자·지팡이 사탕, 남은 것은 캐시로", async () => {
    const o = await open({ file: "shop.html#event", api: true, loggedIn: true, evPatch: winterEv({ skins: [], balance: 4, earned: 4 }) }); await o.page.locator("#event-cards .card").nth(3).waitFor({ timeout: 8000 }).catch(() => {}); return { ...o, shot: "#event-sec" }; }],
  ["winter-3d", "3D 던전에서 손에 든 지팡이 사탕", async () => view3d({ file: "?event=winter", api: true, evPatch: winterEv(), seed: { rl_save: save(12, "blog-w3d", { hp: 2000, mh: 2000, a: 120 }), "rl_inv:g:DEV": inv(g40.filter(it => it.slot !== "offhand")), rl_skin_wear: JSON.stringify({ weapon: "candy_cane" }) } },
    [{ ...M.makeMonster(M.MONSTERS.find(m => m.id === "skeleton"), "normal", 12), hp: 1e6, maxHp: 1e6, atk: 1, at: 2 }], { wait: 300 })],
  ["shop", "캐시와 스킬 스킨 상점", async () => open({ file: "shop.html", api: true, loggedIn: true })],
  ["lang-en", "영어로 바뀐 로비", async () => open({ scene: "lobby", lang: "en", seed: { rl_save: save(40, "blog-en"), "rl_inv:g:DEV": inv(g40) } })],
  ["lang-ja", "일본어로 바뀐 인벤토리", async () => { const o = await open({ lang: "ja", seed: { rl_save: save(30, "blog-ja"), "rl_inv:g:DEV": inv(g40) } }); await press(o.page, ["i"]); return o; }],
  // 픽셀 그림: 게임 화면(캔버스)만 실제 픽셀로. 같은 층을 글자로 보기로도 한 장 더
  // pixel-dungeon·pixel-hell은 전체 지도(rl_view=full), pixel-zoom은 기본 시점(가까이 보기)
  ["pixel-dungeon", "픽셀 그림으로 바뀐 던전", async () => ({ ...await explored({ dsf: 1.6, seed: { rl_view: "full", rl_save: save(7, "blog-px7", { hp: 180, mh: 230, a: 26, g: 410, l: 10 }), "rl_inv:g:DEV": inv(g40.slice(0, 3)) } }, { add: [{ dx: 1, dy: 0, ...M.makeMonster(M.MONSTERS.find(m => m.id === "orc"), "elite", 7) }, { dx: -1, dy: 1, ...M.makeMonster(M.MONSTERS.find(m => m.id === "skeleton"), "normal", 7) }] }),
    shot: "#game" })],
  ["pixel-hell", "헬 던전도 픽셀 그림으로: 네임드 보스 불가사리", async () => { const o = await explored({ dsf: 1.6, seed: { rl_view: "full", rl_save: save(10, "blog-pxhell", { z: "hell", hp: 21000, mh: 26000, a: 3000 }), "rl_inv:g:DEV": inv(g150) } }, { add: [{ dx: 1, dy: 0, ...M.makeNamedBoss(10), hp: 2e9, maxHp: 2e9, atk: 5 }] }); await press(o.page, [".", "."], 150); return { ...o, shot: "#game" }; }],
  ["pixel-zoom", "가까이 보기: 플레이어 주변 방 하나 정도만 크게", async () => ({ ...await explored({ dsf: 1.6, seed: { rl_save: save(9, "blog-pxzoom", { hp: 200, mh: 260, a: 28, g: 520, l: 11 }), "rl_inv:g:DEV": inv(g40.slice(0, 3)) } }, { add: [{ dx: 1, dy: 0, ...M.makeMonster(M.MONSTERS.find(m => m.id === "orc"), "elite", 9) }, { dx: -1, dy: -1, ...M.makeMonster(M.MONSTERS.find(m => m.id === "wolf"), "normal", 9) }] }), shot: "#game" })],
  // 플레이어 그림: 장비 없음(속옷만) / 장비를 낀 모습, 공격하는 순간 (몬스터가 앞으로 찌르고 붉게 번쩍)
  ["doll-naked", "장비가 하나도 없으면 속옷만", async () => ({ ...await explored({ dsf: 1.6, seed: { rl_save: save(3, "blog-naked", { hp: 60, mh: 60, a: 5, g: 20, l: 2 }), "rl_inv:g:DEV": inv([]) } }, { add: [{ dx: 1, dy: 0, ...M.makeMonster(M.MONSTERS.find(m => m.id === "rat"), "normal", 3) }] }), shot: "#game" })],
  ["doll-gear", "낀 장비가 등급 색으로 보여요", async () => ({ ...await explored({ dsf: 1.6, seed: { rl_save: save(40, "blog-gear", { hp: 900, mh: 1200, a: 60 }), "rl_inv:g:DEV": inv(g40) } }, { add: [{ dx: 1, dy: 0, ...M.makeMonster(M.MONSTERS.find(m => m.id === "troll"), "elite", 40) }] }), shot: "#game" })],
  // 움직이는 그림(GIF): 페이지 안에서 키를 누르며 캔버스를 40ms마다 찍어서 이어 붙임. 플레이어 주변 7×5칸만
  ["anim-fight", "공격·반격·쓰러짐·걷기 움직임", async () => {
    const o = await explored({ dsf: 1.6, seed: { rl_save: save(40, "blog-anim", { hp: 1e6, mh: 1e6, a: 900 }), "rl_inv:g:DEV": inv(g40.filter(it => it.slot !== "offhand")) } },
      { add: [{ dx: 1, dy: 0, ...M.makeMonster(M.MONSTERS.find(m => m.id === "minotaur"), "normal", 40), hp: 1e9, maxHp: 1e9, atk: 40 }, { dx: 0, dy: 1, ...M.makeMonster(M.MONSTERS.find(m => m.id === "orc"), "normal", 40), hp: 1, maxHp: 1, atk: 0 }] });
    await sleep(800);
    return { ...o, frames: await record(o.page, [["ArrowRight", 150], ["ArrowRight", 750], ["ArrowDown", 1350], ["ArrowDown", 1950], ["ArrowUp", 2350]], 2900) }; }],
  ["anim-walk", "걷기: 한 걸음마다 통통 뛰고 좌우로 뒤뚱, 발밑에 먼지", async () => {
    const o = await explored({ dsf: 1.6, seed: { rl_save: save(5, "blog-walk", { hp: 1e6, mh: 1e6, a: 900 }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.evaluate(() => { const L = JSON.parse(localStorage.getItem("rl_level")); L.enemies = []; localStorage.setItem("rl_level", JSON.stringify(L)); });
    await o.page.reload(); await sleep(900);
    // 갈 수 있는 쪽으로 왔다 갔다 (벽이면 반대로)
    const keys = await o.page.evaluate(() => { const L = JSON.parse(localStorage.getItem("rl_level")), open = (x, y) => L.map[y * 32 + x] !== "0";
      const [a, b] = open(L.px - 1, L.py) && open(L.px - 2, L.py) ? ["ArrowLeft", "ArrowRight"] : ["ArrowRight", "ArrowLeft"];
      return [a, a, b, b, b, b, a, a].map((k, i) => [k, 120 + i * 300]); });
    return { ...o, frames: await record(o.page, keys, 2700, { cols: 5, rows: 3, every: 50 }), delay: 5 }; }],
  // 점프: 앞을 막은 몬스터를 넘어 2칸 (J + 방향). 갈 수 있는 쪽을 찾아 몬스터를 그 앞에 둠
  ["anim-jump", "점프: 앞을 막은 몬스터를 훌쩍 넘어 2칸", async () => {
    const o = await explored({ dsf: 1.6, seed: { rl_save: save(8, "blog-jump", { hp: 1e6, mh: 1e6, a: 30 }), "rl_inv:g:DEV": inv(g40) } });
    const dir = await o.page.evaluate(() => { const L = JSON.parse(localStorage.getItem("rl_level")), open = (x, y) => L.map[y * 32 + x] !== "0" && !L.enemies.some(e => e.x === x && e.y === y);
      const d = [[1, 0, "ArrowRight"], [-1, 0, "ArrowLeft"], [0, 1, "ArrowDown"], [0, -1, "ArrowUp"]].find(([dx, dy]) => open(L.px + dx, L.py + dy) && open(L.px + dx * 2, L.py + dy * 2) && open(L.px + dx * 3, L.py + dy * 3));
      L.enemies = L.enemies.filter(e => Math.abs(e.x - L.px) + Math.abs(e.y - L.py) > 4); localStorage.setItem("rl_level", JSON.stringify(L)); return d; });
    await o.page.evaluate(([dx, dy, id, m]) => { const L = JSON.parse(localStorage.getItem("rl_level")); L.enemies.push({ ...m, x: L.px + dx, y: L.py + dy }); localStorage.setItem("rl_level", JSON.stringify(L)); },
      [dir[0], dir[1], 0, { ...M.makeMonster(M.MONSTERS.find(m => m.id === "troll"), "normal", 8), hp: 1e9, maxHp: 1e9, atk: 1 }]);
    await o.page.reload(); await sleep(900);
    return { ...o, frames: await record(o.page, [["j", 300], [dir[2], 450]], 1500, { cols: 6, rows: 4, every: 40 }) }; }],
  // 세트 스킬 이펙트 GIF: 세트 2개 + 흡혈 지팡이, 주변에 단단한 몬스터. 제자리 대기(Space)만 → 2턴마다 스킬
  ...[["skill-fire", "파이어볼: 날아가서 3×3으로 터짐", [513, 806]], ["skill-frost", "프로스트 노바: 얼음 고리가 퍼짐", [96, 775]], ["skill-storm", "체인 라이트닝: 번개가 차례로 튕김", [56, 464]]].map(([name, caption, ks]) => [name, caption, async () => {
    const gear = [...ks.map(k => I.generate(`fx|n20|k${k}`, "golden", 95)), I.generate("ls|k10", "golden", 40)];
    const foe = (dx, dy, id) => ({ dx, dy, ...M.makeMonster(M.MONSTERS.find(m => m.id === id), "normal", 20), hp: 1e9, maxHp: 1e9, atk: 1 });
    const o = await explored({ dsf: 1.6, seed: { rl_save: save(20, `blog-${name}`, { hp: 5000, mh: 1e6, a: 400 }), "rl_inv:g:DEV": inv(gear) } },
      { add: [foe(1, 0, "orc"), foe(-1, 1, "goblin"), foe(2, -1, "skeleton"), foe(0, -1, "kobold"), foe(-2, 0, "wolf")] });
    await sleep(800);
    return { ...o, frames: await record(o.page, [".", ".", ".", ".", "."].map((k, i) => [k, 100 + i * 480]), 2500) }; }]),
  // 흡혈: 공격하면 맞은 숫자(흰색)와 함께 플레이어 위에 찬 HP가 초록 +N (화면 글자라 #stage를 찍음)
  ["heal-green", "흡혈로 찬 HP는 초록 숫자로", async () => {
    const o = await explored({ dsf: 1.6, seed: { rl_save: save(20, "blog-heal", { hp: 5000, mh: 1e6, a: 2000 }), "rl_inv:g:DEV": inv([I.generate("ls|k10", "golden", 40)]) } },
      { add: [{ dx: 1, dy: 0, ...M.makeMonster(M.MONSTERS.find(m => m.id === "orc"), "normal", 20), hp: 1e9, maxHp: 1e9, atk: 1 }] });
    await sleep(700); await o.page.keyboard.press("ArrowRight"); await sleep(330);
    return { ...o, shot: "#stage", nowait: true }; }],
  // 점프 던전 1층 (시험판): 던전에서 포탈(P)로 마을에 나와 점프 던전 문으로. 화염·뇌전 세트 2개씩 + 장비
  //   키를 정해진 시각에 누르고 떼며 바닥을 달리고 더블 점프 → 몬스터가 쫓아오고, 휘두르기·화염구·체인 라이트닝. 화면 전체를 3/8 크기로 60ms마다
  ["hunt-fight", "점프 던전: 휘두르기, 날아가는 화염구, 차례로 튕기는 체인 번개", async () => {
    const W = 32, H = 24, lv = JSON.stringify({ rid: "blog-hunt", d: 3, turn: 3, map: Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x < 2 || y < 2 || x > 14 || y > 10 ? 0 : 1)).join("")).join(""), seen: "1".repeat(W * H), px: 5, py: 5, shop: null, enemies: [], items: [] });
    const fire = [513, 806, 56, 464].map(k => I.generate(`fx|n20|k${k}`, "golden", 95));   // 화염의 세트(투구·장화) + 뇌전의 세트(바지·갑옷): 파이어볼 + 체인 라이트닝
    const o = await open({ dsf: 1.6, api: true, staff: true, seed: { rl_save: save(3, "blog-hunt", { hp: 500, mh: 500, a: 10 }), rl_level: lv, "rl_inv:g:DEV": inv([...fire, ...g40.filter(it => !fire.some(f => f.slot === it.slot))]) } });
    await sleep(1200); await press(o.page, ["p"], 300);
    await goDoor(o.page, "towerHell");   // dc#100부터 점프 던전은 왼쪽 끝 한 칸 문(헬 50층)만
    await sleep(500);
    const plan = [["ArrowRight", 200, 1100], ["ArrowRight", 2400, 3000], [" ", 3700, 4000], [" ", 4050, 4350], ["ArrowLeft", 3750, 4400]];   // 끝에 더블 점프로 위 발판
    const frames = await o.page.evaluate(([plan, ms]) => new Promise(done => {
      const c = document.getElementById("game"), cut = document.createElement("canvas"); cut.width = c.width * 0.375; cut.height = c.height * 0.375;
      const out = [], t0 = performance.now(), fire = (type, key) => window.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }));
      for (const [key, a, b] of plan) { setTimeout(() => fire("keydown", key), a); setTimeout(() => fire("keyup", key), b); }
      const grab = () => { cut.getContext("2d").drawImage(c, 0, 0, cut.width, cut.height); out.push(cut.toDataURL()); if (performance.now() - t0 < ms) setTimeout(grab, 60); else done(out); };
      grab();
    }), [plan, 6000]);
    return { ...o, frames, delay: 6 }; }],
  // 점프 던전 휴대폰 화면: 왼손 ◀ ▶ (▼), 오른손 큰 점프 버튼. 게임 화면과 버튼만 (위쪽 메뉴는 잘라냄)
  ["hunt-phone", "휴대폰: 왼손으로 ◀ ▶, 오른손으로 큰 점프 버튼", async () => {
    const W = 32, H = 24, lv = JSON.stringify({ rid: "blog-hunt", d: 3, turn: 3, map: Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => (x < 2 || y < 2 || x > 14 || y > 10 ? 0 : 1)).join("")).join(""), seen: "1".repeat(W * H), px: 5, py: 5, shop: null, enemies: [], items: [] });
    const o = await open({ touch: true, viewport: { width: 390, height: 844 }, dsf: 2, api: true, staff: true, seed: { rl_save: save(3, "blog-hunt", { hp: 500, mh: 500, a: 10 }), rl_level: lv, "rl_inv:g:DEV": inv(g40) } });
    await sleep(1200); await press(o.page, ["p"], 300);
    await goDoor(o.page, "towerHell");   // dc#100부터 점프 던전은 왼쪽 끝 한 칸 문(헬 50층)만
    await sleep(1800);
    await o.page.evaluate(() => { const g = document.getElementById("stage") || document.getElementById("game"); window.scrollTo(0, g.getBoundingClientRect().top + scrollY - 8); });
    await sleep(300);
    const shotPath = path.join(OUT, "hunt-phone.png");
    const top = await o.page.evaluate(() => (document.getElementById("stage") || document.getElementById("game")).getBoundingClientRect().top), pad = await o.page.evaluate(() => document.getElementById("touch-pad").getBoundingClientRect().bottom);
    await o.page.screenshot({ path: shotPath, clip: { x: 0, y: Math.max(0, top - 6), width: 390, height: Math.min(844, pad + 8) - Math.max(0, top - 6) } });
    return { ...o, prebuilt: true }; }],
  // 마을 (dc#90): 옆에서 보는 로비. 대장간 앞에서 오른쪽으로 걸으며 더블 점프, 다른 사람(게스트)도 보임. 화면 전체를 3/8 크기로 60ms마다
  ["town-walk", "옆에서 보는 마을: 걷고 더블 점프하며 건물 문 앞으로", async () => {
    const o = await open({ scene: "lobby", api: true, dsf: 1.6, others: [["게스트 #3fa2c1", 15], ["게스트 #a81d05", 19], ["게스트 #9b07de", 27]], seed: { rl_save: save(40, "blog-town"), "rl_inv:g:DEV": inv(g40) } });
    await goDoor(o.page, "market", { enter: false }); await sleep(1200);
    const plan = [["ArrowRight", 200, 2600], [" ", 900, 1200], [" ", 1250, 1550], ["ArrowRight", 3300, 4300], [" ", 3500, 3800]];
    const frames = await o.page.evaluate(([plan, ms]) => new Promise(done => {
      const c = document.getElementById("game"), cut = document.createElement("canvas"); cut.width = c.width * 0.375; cut.height = c.height * 0.375;
      const out = [], t0 = performance.now(), fire = (type, key) => window.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }));
      for (const [key, a, b] of plan) { setTimeout(() => fire("keydown", key), a); setTimeout(() => fire("keyup", key), b); }
      const grab = () => { cut.getContext("2d").drawImage(c, 0, 0, cut.width, cut.height); out.push(cut.toDataURL()); if (performance.now() - t0 < ms) setTimeout(grab, 60); else done(out); };
      grab();
    }), [plan, 5200]);
    return { ...o, frames, delay: 6 }; }],
  // 마을 휴대폰 화면: 왼손 ◀ ▶ · ▲ 들어가기, 오른손 큰 점프 버튼. 문 앞에 서 있을 때
  ["town-phone", "휴대폰: 문 앞에서 ▲ 들어가기", async () => {
    const o = await open({ scene: "lobby", touch: true, viewport: { width: 390, height: 844 }, dsf: 2, seed: { rl_save: save(40, "blog-town"), "rl_inv:g:DEV": inv(g40) } });
    await goDoor(o.page, "market", { enter: false }); await sleep(800);
    await o.page.evaluate(() => { const g = document.getElementById("stage") || document.getElementById("game"); window.scrollTo(0, g.getBoundingClientRect().top + scrollY - 8); });
    await sleep(300);
    const shotPath = path.join(OUT, "town-phone.png");
    const top = await o.page.evaluate(() => (document.getElementById("stage") || document.getElementById("game")).getBoundingClientRect().top), pad = await o.page.evaluate(() => document.getElementById("touch-pad").getBoundingClientRect().bottom);
    await o.page.screenshot({ path: shotPath, clip: { x: 0, y: Math.max(0, top - 6), width: 390, height: Math.min(844, pad + 8) - Math.max(0, top - 6) } });
    return { ...o, prebuilt: true }; }],
  // 친구 피드백 반영 (dc#91): 처음 온 사람 안내 말풍선 (마을)
  ["newbie-intro", "처음 온 사람에게 보이는 안내 말풍선", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: {} });
    await sleep(500);
    return { ...o, shot: "#stage" }; }],
  // 장비 비교: 가방의 더 좋은 무기를 고르면 지금 낀 것과 비교 (▲ 초록 · ▼ 빨강), 가방·장착 칸에 장비 그림
  ["newbie-compare", "장비 비교와 장비 그림", async () => {
    const eq = gear(25, "golden", "blogcmp0"), better = gear(45, "golden", "blogcmp1").filter(it => ["weapon", "head", "chest"].includes(it.slot));
    const o = await open({ seed: { rl_save: save(30, "blog-cmp"), "rl_inv:g:DEV": inv(eq, [...better, ...gear(20, "drop", "blogcmp2").slice(0, 4)]) } });
    await press(o.page, ["i"]); await sleep(300);
    await o.page.locator(".bag-item:has(.better)").first().click(); await sleep(300);   // ▲가 붙은(끼면 더 강한) 아이템
    return { ...o, shot: "#inv-modal .modal" }; }],
  // 휴대폰 던전: 왼손 십자, 오른손 큰 포션(HP가 적으면 빨갛게 깜빡임)·점프, 위 줄 메뉴. 머리 위 HP 막대
  ["newbie-phone", "휴대폰 던전: 왼손 방향, 오른손 포션·점프", async () => {
    const o = await explored({ touch: true, viewport: { width: 390, height: 844 }, dsf: 2, seed: { rl_save: save(8, "blog-nbphone", { hp: 200, mh: 1200 }), "rl_inv:g:DEV": inv(g40), rl_tips: JSON.stringify(["dungeon", "lowhp", "gear", "intro"]) } });
    await sleep(500);
    await o.page.evaluate(() => { const g = document.getElementById("stage"); window.scrollTo(0, g.getBoundingClientRect().top + scrollY - 8); });
    await sleep(300);
    const shotPath = path.join(OUT, "newbie-phone.png");
    const top = await o.page.evaluate(() => document.getElementById("stage").getBoundingClientRect().top), pad = await o.page.evaluate(() => document.getElementById("touch-pad").getBoundingClientRect().bottom);
    await o.page.screenshot({ path: shotPath, clip: { x: 0, y: Math.max(0, top - 6), width: 390, height: Math.min(844, pad + 8) - Math.max(0, top - 6) } });
    return { ...o, prebuilt: true }; }],
  // 지도 겹쳐 보기 (dc#92): 탐험한 층에서 Tab → 가 본 곳의 벽 윤곽이 반투명 선으로
  ["walk-overlay", "디아블로처럼 화면 위에 겹쳐 보는 지도 (Tab · 휴대폰 지도 버튼)", async () => {
    const o = await explored({ dsf: 1.6, seed: { rl_save: save(12, "blog-overlay", { hp: 900, mh: 900, a: 300 }), "rl_inv:g:DEV": inv(g40), rl_tips: JSON.stringify(["dungeon", "gear", "lowhp", "intro"]) } });
    await o.page.keyboard.press("Tab"); await sleep(300);
    return { ...o, shot: "#game" }; }],
  // 칸을 누르면 자동으로 걸어감: 탐험한 층에서 멀리 있는 바닥 칸을 클릭 → 길을 찾아 걸어감 (노란 ×가 목표)
  ["walk-tap", "가고 싶은 칸을 누르면 거기까지 자동으로", async () => {
    const o = await explored({ dsf: 1.6, seed: { rl_save: save(12, "blog-tap", { hp: 900, mh: 900, a: 300 }), "rl_inv:g:DEV": inv(g40), rl_tips: JSON.stringify(["dungeon", "gear", "lowhp", "intro"]) } });
    await o.page.evaluate(() => { const L = JSON.parse(localStorage.getItem("rl_level")); L.enemies = []; localStorage.setItem("rl_level", JSON.stringify(L)); });   // 몬스터가 보이면 멈추므로 비움
    await o.page.reload(); await sleep(900);
    // 지금 화면 안의 가장 먼 바닥 칸 (가 본 곳)
    const t = await o.page.evaluate(() => { const L = JSON.parse(localStorage.getItem("rl_level")), W = 32; let best = null;
      for (let y = Math.max(1, L.py - 5); y <= Math.min(22, L.py + 5); y++) for (let x = Math.max(1, L.px - 7); x <= Math.min(30, L.px + 7); x++)
        if (L.map[y * W + x] === "1" && L.seen[y * W + x] === "1" && !L.enemies.some(e => e.x === x && e.y === y)) { const d = Math.abs(x - L.px) + Math.abs(y - L.py); if (!best || d > best.d) best = { x, y, d }; }
      return best; });
    const frames = await o.page.evaluate(([tx, ty, ms]) => new Promise(done => {
      const c = document.getElementById("game"), cut = document.createElement("canvas"); cut.width = c.width * 0.375; cut.height = c.height * 0.375;
      const out = [], t0 = performance.now();
      setTimeout(() => { const s = window.RLWalk.screenOf(tx, ty); for (const type of ["pointerdown", "pointerup"]) c.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: s.x, clientY: s.y, pointerType: "mouse", button: 0, isPrimary: true })); }, 500);
      const grab = () => { cut.getContext("2d").drawImage(c, 0, 0, cut.width, cut.height); out.push(cut.toDataURL()); if (performance.now() - t0 < ms) setTimeout(grab, 60); else done(out); };
      grab();
    }), [t.x, t.y, 3600]);
    return { ...o, frames, delay: 6 }; }],
  // 튜토리얼 (dc#94): 해 본 단계에 ✓, 다 할 때까지 남아 있음
  ["tutorial-steps", "튜토리얼: 해 본 단계에 ✓, 다 해야 닫혀요", async () => {
    const o = await explored({ dsf: 1.6, seed: { rl_save: save(3, "blog-tut", { hp: 900, mh: 900, a: 300 }), "rl_inv:g:DEV": inv(g40.slice(0, 3)), rl_tut_on: JSON.stringify(["dungeon"]), rl_tut: JSON.stringify(["enter", "attack", "map"]), rl_tips: JSON.stringify(["intro"]) } });
    await sleep(300);
    return { ...o, shot: "#stage" }; }],
  // 점프 던전을 내린 마을 (dc#96): 왼쪽 끝 건물 자리가 빈 거리
  ["town-nojump", "점프 던전 건물이 있던 마을 왼쪽 끝", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: { rl_save: save(40, "blog-town"), "rl_inv:g:DEV": inv(g40) } });
    await goDoor(o.page, "towerHell", { enter: false }); await sleep(800);
    return { ...o, shot: "#stage" }; }],
  // 마을 정가운데 웨이포인트 (dc#100): 왼쪽 던전 입구, 오른쪽 골드 던전
  ["town-center", "마을 정가운데의 웨이포인트", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: { rl_save: save(40, "blog-towncenter", {}, { wp: { n: [10, 20, 30], m: [10] } }), "rl_inv:g:DEV": inv(g40) } });
    await goDoor(o.page, "waypoint", { enter: false }); await sleep(800);
    return { ...o, shot: "#stage" }; }],
  // 웨이포인트·묘비·튜토리얼 (dc#97)
  ["wp-picker", "마을 웨이포인트: 활성화한 층부터 바로", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: { rl_save: save(40, "blog-wp", {}, { wp: { n: [10, 20, 30], m: [10] } }), "rl_inv:g:DEV": inv(g40) } });
    await goDoor(o.page, "waypoint");
    await sleep(300);
    return { ...o, shot: ".wp-modal" }; }],
  ["wp-grave", "10층: 시작 자리 옆 웨이포인트(◎)와 내 묘비(†)", async () => {
    const o = await open({ dsf: 1.6, seed: { rl_save: save(10, "blog-grave", { hp: 900, mh: 1200 }, { wp: { n: [10] }, tb: { d: 10, z: "normal", x: 14, y: 11, g: 12340 } }),
      rl_level: level(10, "blog-grave", undefined, [], { wp: { x: 11, y: 12 }, grave: { x: 14, y: 11 } }), "rl_inv:g:DEV": inv(g40) } });
    await sleep(400);
    return { ...o, shot: "#stage" }; }],
  ["tutorial-one", "튜토리얼: 왼쪽 위에 하나씩, 해 본 단계에 ✓", async () => {
    const o = await explored({ dsf: 1.6, seed: { rl_save: save(3, "blog-tut1", { hp: 300, mh: 300, a: 30 }, { best: 3, clr: 0, nb: 0, nclr: 0, hb: 0 }), "rl_inv:g:DEV": inv(g40.slice(0, 3)), rl_tut: JSON.stringify(["enter", "attack", "map"]) } });
    await sleep(300);
    return { ...o, shot: "#stage" }; }],
  // 소리 (dc#99): 🔊 버튼 → 효과음·배경 음악 켜기와 크기
  ["sound-settings", "🔊 소리 설정: 효과음과 배경 음악", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: { rl_save: save(40, "blog-snd"), "rl_inv:g:DEV": inv(g40) } });
    await o.page.locator("#sound-btn").click(); await sleep(300);
    return { ...o, shot: ".sound-modal" }; }],
  // 발소리 (dc#104): 소리 설정에 "발소리" 켜기·끄기가 생김
  ["sound-steps", "🔊 소리 설정: 효과음과 따로 발소리만 끌 수 있어요", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: { rl_save: save(40, "blog-steps"), "rl_inv:g:DEV": inv(g40) } });
    await o.page.locator("#sound-btn").click(); await sleep(300);
    return { ...o, shot: ".sound-modal" }; }],
  // 포털 빌드 (dc#102): 혼자 하는 버전의 쓰러진 창 — 캐시·계정 대신 "광고 보고 부활"
  ["portal-death", "포털 버전: 쓰러지면 광고를 보고 부활", async () => {
    const dead = { d: 12, hp: 0, mh: 64, a: 14, g: 3200, l: 12, x: 300, xn: 865, rid: "blog-portal", k: 40, pp: 0 };
    const o = await open({ portal: true, seed: { rl_save: JSON.stringify({ v: 1, f50: 1, season: 4, best: 40, clr: 1, nb: 50, nclr: 1, hb: 20, dead }), "rl_inv:g:DEV": inv(g40.slice(0, 4)) } });
    await sleep(600);
    return o; }],
  // 블로그 게임 이미지 페이지 (dc#103): 썸네일 미리보기와 내려받기 버튼, 전체 zip
  ["media-page", "블로그의 게임 이미지 페이지: 누르면 원래 크기, 내려받기 버튼과 전체 zip", async () => {
    const o = await open({ file: "blog/media.html", viewport: { width: 900, height: 900 } });
    await o.page.evaluate(async () => { const list = [...document.images]; list.forEach(i => { i.loading = "eager"; }); await Promise.all(list.map(i => i.decode().catch(() => {}))); });
    return o; }],
  // 무료 선물 (dc#105): 게임 화면 오른쪽 위에 반짝이는 배너 → 광고 → 3개 중 하나 고르기
  ["gift-banner", "받을 수 있으면 게임 화면 오른쪽 위에 반짝이는 배너", async () => {
    const o = await open({ scene: "lobby", api: true, dsf: 1.6, seed: { rl_save: save(40, "blog-gift"), "rl_inv:g:DEV": inv(g40) } });
    await o.page.locator("#gift-banner").waitFor({ state: "visible", timeout: 5000 }); await sleep(600);
    return { ...o, shot: "#stage" }; }],
  ["gift-pick", "광고를 보고 나면 세트·유니크 3개 중 하나를 골라요 (dc#183부터는 펫)", async () => {
    const o = await open({ scene: "lobby", api: true, dsf: 1.6, seed: { rl_save: save(40, "blog-gift"), "rl_inv:g:DEV": inv(g40) } });
    await o.page.locator("#gift-banner").click();
    await o.page.locator("#ad-claim:not([disabled])").waitFor({ timeout: 5000 }); await o.page.locator("#ad-claim").click();
    await o.page.locator("#gift-modal").waitFor({ state: "visible", timeout: 5000 }); await sleep(300);
    return { ...o, shot: ".modal.gift" }; }],
  // 무료 선물 펫 (dc#183): 아직 없는 펫 3마리 (보스·네임드 한 칸 + 일반 몬스터 두 칸)
  ["gift-pets", "광고를 보고 나면 아직 없는 펫 3마리 중 하나를 골라요", async () => {
    const o = await open({ scene: "lobby", api: true, dsf: 1.6, seed: { rl_save: save(40, "blog-gift"), "rl_inv:g:DEV": inv(g40) } });
    await o.page.locator("#gift-banner").click();
    await o.page.locator("#ad-claim:not([disabled])").waitFor({ timeout: 5000 }); await o.page.locator("#ad-claim").click();
    await o.page.locator("#gift-modal").waitFor({ state: "visible", timeout: 5000 }); await sleep(300);
    return { ...o, shot: ".modal.gift" }; }],
  // 펫을 모두 모은 뒤의 무료 선물 (dc#184): 캐시 1~3개 카드 하나
  ["gift-cash", "펫을 모두 모으면 무료 선물은 캐시 1~3개", async () => {
    giftCash = true;
    const o = await open({ scene: "lobby", api: true, dsf: 1.6, seed: { rl_save: save(40, "blog-gift"), "rl_inv:g:DEV": inv(g40) } });
    await o.page.locator("#gift-banner").click();
    await o.page.locator("#ad-claim:not([disabled])").waitFor({ timeout: 5000 }); await o.page.locator("#ad-claim").click();
    await o.page.locator("#gift-modal").waitFor({ state: "visible", timeout: 5000 }); await sleep(300);
    giftCash = false;
    return { ...o, shot: ".modal.gift" }; }],
  // 레벨 (dc#95): 쓰러진 창에 잃을 경험치, 위 능력치 줄에 레벨 보너스 %
  ["level-death", "쓰러진 창: 레벨은 그대로, 경험치 10%만 잃어요", async () => {
    const dead = { d: 12, hp: 0, mh: 64, a: 14, g: 3200, l: 12, x: 300, xn: 865, rid: "blog-lvl", k: 40, pp: 0 };
    const o = await open({ seed: { rl_save: JSON.stringify({ v: 1, f50: 1, season: 4, best: 40, clr: 1, nb: 50, nclr: 1, hb: 20, dead }), "rl_inv:g:DEV": inv(g40.slice(0, 4)) } });
    await sleep(600);
    return o; }],
  ["pixel-dex", "도감에도 몬스터 그림", async () => { const seen = Object.fromEntries([...M.MONSTERS.slice(0, 30).map(m => m.id), ...M.BOSSES.map(b => b.id)].map(k => [k, true])); const o = await open({ seed: { rl_save: save(30, "blog-pxdex"), "rl_dex:g:DEV": JSON.stringify({ seen, kills: Object.fromEntries(Object.keys(seen).map((k, i) => [k, 3 + i * 7])) }) } }); await press(o.page, ["b"]); await sleep(300); await o.page.evaluate(() => document.querySelectorAll("#dex-modal, #dex-modal *").forEach(e => { e.scrollTop = 0; })); return o; }],
  // 정식 v2 (dc#140): 매 층 축복 · 보스 유물 · 아이콘 줄 · 자동 장비 · 숫자만 남은 아이템
  ["v2-bless", "새 층에 내려가면 축복 3개 중 1개를 골라요 (1·2·3 키, 강화석이나 골드로 다시 뽑기)", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_save: save(12, "blog-v2b", { bz: { normal: 11 }, bl: { might: 3, vigor: 2, first: 1 }, rl: { grail: 1 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "#bless-modal .modal" }; }],
  ["v2-relic", "보스를 쓰러뜨리면 유물: 능력치와 그 상한을 같이 올려요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_save: save(15, "blog-v2r", { bz: { normal: 15 }, pq: [{ r: 1, s: "blog-v2r|normal|15|r" }], bl: { might: 4, vigor: 3, stone: 2, king: 1 }, rl: { grail: 1, hawk: 1 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "#bless-modal .modal" }; }],
  ["v2-bar", "능력치 줄 아래 아이콘: 유물(금테)과 축복, 겹친 수. 누르면 전체 목록", async () => {
    const o = await open({ dsf: 2, seed: { rl_bless: "on", rl_save: save(23, "blog-v2bar", { bz: { normal: 23 }, bl: { might: 5, vigor: 4, stone: 3, first: 2, king: 1, brew: 2, guide: 1, hero: 1 }, rl: { grail: 2, hawk: 1, heart: 1 } }), "rl_inv:g:DEV": inv(g40) } });
    return { ...o, shot: "#bless-bar" }; }],
  ["v2-autogear", "줍는 즉시: 중복이면 강화 +1, 더 좋으면 강화를 이어받아 바꿔 끼고, 나머지는 분해", async () => {
    const pick = (seed, want, lvl) => { for (let k = 0; k < 3000; k++) { const it = I.generate(`${seed}|${k}`, "drop", lvl); if (want(it)) return it; } return I.generate(seed, "drop", lvl); };
    const eq = g40.map(it => ({ ...it, rarity: it.slot === "chest" ? "rare" : it.slot === "head" ? "epic" : it.rarity }));
    const dupe = { ...pick("blog-v2ag-a", it => it.slot === "chest", 40), rarity: "rare" }, better = pick("blog-v2ag-b", it => it.slot === "head" && it.rarity === "legendary", 48), weak = pick("blog-v2ag-c", it => it.rarity === "common", 30);
    const o = await explored({ dsf: 1.4, seed: { rl_autogear: "1", rl_save: save(24, "blog-v2ag", { bz: { normal: 24 } }), "rl_inv:g:DEV": inv(eq) } });
    // 세 아이템을 바로 옆 바닥 한 칸에 겹쳐 놓고 한 걸음 (한 칸의 아이템은 한꺼번에 주움)
    const key = await o.page.evaluate((its) => { const L = JSON.parse(localStorage.getItem("rl_level")), W = 32;
      const dirs = [[1, 0, "ArrowRight"], [-1, 0, "ArrowLeft"], [0, 1, "ArrowDown"], [0, -1, "ArrowUp"]], d = dirs.find(([dx, dy]) => L.map[(L.py + dy) * W + L.px + dx] !== "0") || dirs[0];
      L.enemies = []; L.items = its.map(item => ({ x: L.px + d[0], y: L.py + d[1], type: "gear", item, from: "monster" }));
      localStorage.setItem("rl_level", JSON.stringify(L)); return d[2]; }, [dupe, better, weak]);
    await o.page.reload(); await sleep(900);
    await o.page.evaluate(() => { document.getElementById("log").innerHTML = ""; });
    await press(o.page, [key], 600);
    return { ...o, shot: "#log" }; }],
  ["v2-item", "아이템 상세: 이제 부위·등급·던전·레벨·강화로 정해지는 숫자만", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(24, "blog-v2it"), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("i"); await sleep(400);
    await o.page.locator("#inv-equip .slot").nth(1).click(); await sleep(300);
    return { ...o, shot: "#inv-detail" }; }],
  // 거래소 점검·마을 정리: 거래소 문 앞(회색 "점검 중"), 들어가면 점검 안내와 우편함
  ["v2-town", "정리한 마을 왼쪽: 거래소(점검 중) 옆에 우편함, 바로 옆 시간 상점", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: { rl_market: "paused", rl_save: save(40, "blog-v2town"), "rl_inv:g:DEV": inv(g40) } });
    await goDoor(o.page, "mailbox", { enter: false });
    await o.page.keyboard.down("ArrowRight"); await sleep(260); await o.page.keyboard.up("ArrowRight"); await sleep(900);
    return { ...o, shot: "#stage" }; }],
  // dc#142: 마을 가운데 큰 던전 입구, 속성 스킬 축복 고르기, 싸움에서 속성 스킬
  ["v3-gate", "마을 가운데 큰 던전 입구: 양쪽 탑과 깃발, 빛나는 문장, 큰 화로", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: { rl_market: "paused", rl_save: save(1, "blog-v3gate", {}, { best: 1, clr: 0 }), "rl_inv:g:DEV": inv([]) } });
    await goDoor(o.page, "start", { enter: false });
    await o.page.keyboard.down("ArrowRight"); await sleep(380); await o.page.keyboard.up("ArrowRight"); await sleep(900);
    return { ...o, shot: "#stage" }; }],
  ["v3-elem-pick", "속성 스킬 축복: 화염구 Lv 3, 연쇄 번개 Lv 1 (주황 테두리)", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_save: save(12, "blog-el29", { l: 9, bz: { normal: 11 }, bl: { fire: 2, might: 3, vigor: 2 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "#bless-modal .modal" }; }],
  ["v3-elem-fight", "싸움에서 얼음 폭발과 화염구가 저절로 나가요", async () => {
    const o = await explored({ dsf: 1.4, seed: { rl_bless: "on", rl_save: save(14, "blog-v3f", { l: 12, bz: { normal: 14 }, bl: { fire: 3, ice: 2, bolt: 3, might: 2 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.evaluate(() => { const L = JSON.parse(localStorage.getItem("rl_level")), W = 32, ok = (x, y) => L.map[y * W + x] !== "0";
      const spots = [[2, 0], [2, 1], [1, 2], [-2, 1], [0, -2]].map(([dx, dy]) => [L.px + dx, L.py + dy]).filter(([x, y]) => ok(x, y));
      L.enemies = L.enemies.slice(0, spots.length).map((e, i) => ({ ...e, x: spots[i][0], y: spots[i][1], hp: e.maxHp * 3, maxHp: e.maxHp * 3 }));
      localStorage.setItem("rl_level", JSON.stringify(L)); });
    await o.page.reload(); await sleep(900);
    await o.page.evaluate(() => { document.getElementById("log").innerHTML = ""; });
    await press(o.page, [".", ".", ".", ".", ".", "."], 420);
    return { ...o, shot: "#log" }; }],
  // dc#143: 넓은 지역 · 몬스터를 다 잡으면 계단 · 보스와 부하 · 지도 표시 · 레벨 업 축복
  ["v4-open", "복도 대신 넓게 트인 지역 (일반 12층)", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(12, "blog-v4open", { l: 14 , hp: 99999 }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => { L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 13 ? "1" : "0"; }).join(""); });
    return { ...o, shot: "#stage" }; }],
  ["v4-map", "전체 지도: 가 보지 않은 곳의 보물(!), 보스(빨간 왕관), 가장 좋은 장비(★)", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(15, "blog-v4map", { l: 20 , hp: 99999 }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("."); await sleep(300);
    const best = I.generate("blog-v4map|best", "golden", 22);
    await editLevel(o.page, (L, best) => {
      const far = []; for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (L.map[i] === "1" && Math.abs(x - L.px) + Math.abs(y - L.py) > 30) far.push({ x, y }); }
      L.items.push({ ...far[Math.floor(far.length * 0.3)], type: "gear", item: best });
      L.enemies.push({ ...L.enemies[0], ...far[Math.floor(far.length * 0.8)], kind: "boss", name: "고블린 대장", hp: 900, maxHp: 900 });
    }, best);
    await o.page.keyboard.press("m"); await sleep(600);
    return { ...o, shot: "#stage" }; }],
  ["v4-boss", "보스 층에서 몬스터를 다 잡으면 보스가 부하들과 함께 나타나요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(15, "blog-v4boss", { l: 22 , hp: 99999 }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("."); await sleep(300);
    const dir = await lastFoe(o.page);
    await o.page.evaluate(() => { document.getElementById("log").innerHTML = ""; });
    await o.page.keyboard.press(dir); await sleep(900);
    return { ...o, shot: "#game" }; }],
  ["v4-levelup", "레벨이 오르면 축복 하나를 더 골라요. 속성 축복 카드에는 지금 공격력으로 주는 피해가 보여요", async () => {
    // 레벨 업 후보에 속성 축복이 둘 이상 나오는 판 번호를 찾음 (후보는 판 번호·레벨로 정해짐)
    const have = { fire: 3, might: 2, vigor: 2 };
    let rid = "blog-v4lv0"; for (let k = 0; k < 500; k++) { const r = `blog-v4lv${k}`, off = BL.offer(`${r}|lv|19|0`, have); if (off.filter(BL.isElem).length >= 2) { rid = r; break; } }
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_save: save(12, rid, { l: 18, x: 990, xn: 1000, bz: { normal: 12 }, bl: have }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("."); await sleep(300);
    const dir = await lastFoe(o.page);
    await o.page.keyboard.press(dir); await sleep(900);
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "#bless-modal .modal" }; }],
  ["v4-stairs", "마지막 몬스터를 쓰러뜨린 자리에 계단(>)이 나타났어요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(12, "blog-v4stairs", { l: 18 , hp: 99999 }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("."); await sleep(300);
    const dir = await lastFoe(o.page);
    await o.page.evaluate(() => { document.getElementById("log").innerHTML = ""; });
    await o.page.keyboard.press(dir); await sleep(900);
    return { ...o, shot: "#game" }; }],
  // dc#144: 회피(점프 대신) · 휴대폰은 버튼 없이 화면을 끌어 움직이고 톡 눌러 회피, 세로로 긴 던전 화면
  ["v5-dodge", "Space를 누르면 움직이던 쪽으로 3칸 굴러 피해요 (그동안 무적)", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(6, "blog-v5dodge", { l: 10, hp: 99999 }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("."); await sleep(300);
    // 앞 3칸이 바닥인 쪽을 보게 하고, 그 반대쪽 옆에 몬스터를 세움
    const dir = await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      const d = [[1, 0], [-1, 0]].find(([dx, dy]) => [1, 2, 3, 4, 5].every(k => ok(L.px + dx * k, L.py + dy * k)) && ok(L.px - dx, L.py - dy)) || [1, 0];   // 가로로 (그림이 가로로 길어서)
      L.enemies = [{ ...L.enemies[0], x: L.px - d[0], y: L.py - d[1], hp: 9999, maxHp: 9999, atk: 1 }];
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 9 ? "1" : "0"; }).join("");
      localStorage.setItem("blog_dir", JSON.stringify(d));
    });
    const [dx, dy] = JSON.parse(await o.page.evaluate(() => localStorage.getItem("blog_dir")));
    const step = dx > 0 ? "ArrowRight" : dx < 0 ? "ArrowLeft" : dy > 0 ? "ArrowDown" : "ArrowUp";
    // 몬스터 옆에서 → 그쪽으로 한 걸음, 회피(Space)로 3칸 굴러감, 한 번 더 걸음
    return { ...o, frames: await recordMe(o.page, [[step, 300], [" ", 900], [step, 1700]], 2300, { cols: 9, rows: 5, every: 40 }), delay: 4 }; }],
  ["v5-phone", "휴대폰: 버튼 없이 화면을 끌어 움직이고, 톡 누르면 회피. 던전 화면은 세로로 길게", async () => {
    const o = await open({ dsf: 2, touch: true, viewport: { width: 390, height: 844 }, seed: { rl_save: save(6, "blog-v5phone", { l: 10, hp: 99999, x: 120, xn: 400 }), "rl_inv:g:DEV": inv(g40), rl_tut: JSON.stringify(["intro", "enter", "dungeon"]) } });
    await o.page.evaluate(() => { const b = document.getElementById("tip-close"); if (b && !document.getElementById("tip").hidden) b.click(); });
    await sleep(400);
    await o.page.evaluate(() => window.scrollTo(0, document.getElementById("stats").getBoundingClientRect().top + scrollY - 8));
    await sleep(300);
    return { ...o }; }],
  // dc#145: 가운데가 크게 뚫린 광장, 중간중간 기둥 (전체 지도로 층 전체)
  ["v6-small", "1층은 몬스터가 적어서 작은 광장 (전체 지도)", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(1, "blog-v6small", { l: 1, hp: 99999 }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => { L.seen = "1".repeat(L.map.length); });
    await o.page.keyboard.press("m"); await sleep(600);
    return { ...o, shot: "#stage" }; }],
  ["v6-arena", "20층은 몬스터가 많아 더 넓은 광장, 가운데는 뻥 뚫리고 중간중간 기둥 (전체 지도)", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(20, "blog-v6arena", { l: 24, hp: 99999 }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => { L.seen = "1".repeat(L.map.length); });
    await o.page.keyboard.press("m"); await sleep(600);
    return { ...o, shot: "#stage" }; }],
  // dc#146: 첫 레벨 업에 속성 스킬 고르기, 처음부터 마력탄 (2칸 거리 몬스터)
  ["v7-first-skill", "첫 레벨 업: 속성 스킬 셋 중 하나를 배워요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_save: save(1, "blog-v7first", { l: 1, x: 5, xn: 6, hp: 99999, bz: { normal: 1 } }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    const dir = await lastFoe(o.page);
    await o.page.keyboard.press(dir); await sleep(900);
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "#bless-modal .modal" }; }],
  ["v7-starter", "처음부터 있는 마력탄: 2칸 떨어진 몬스터를 맞혀요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(2, "blog-v7starter", { l: 2, hp: 99999 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      const d = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => ok(L.px + dx, L.py + dy) && ok(L.px + 2 * dx, L.py + 2 * dy)) || [1, 0];
      L.enemies = [{ ...L.enemies[0], x: L.px + 2 * d[0], y: L.py + 2 * d[1], hp: 9999, maxHp: 9999, atk: 0 }];
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [[".", 200], [".", 700], [".", 1200], [".", 1700]], 2200, { cols: 7, rows: 5, every: 40 }), delay: 4 }; }],
  // dc#147: 광장의 몬스터가 모두 나를 향해 몰려옴 (가만히 서 있어도)
  ["v8-chase", "가만히 있어도 광장의 몬스터들이 모두 몰려와요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(3, "blog-v8chase", { l: 4, hp: 99999 }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => { L.seen = "1".repeat(L.map.length); L.enemies = L.enemies.map(e => ({ ...e, atk: 0 })); });
    const keys = Array.from({ length: 9 }, (_, i) => [".", 200 + i * 330]);
    return { ...o, frames: await recordMe(o.page, keys, 3400, { cols: 11, rows: 7, every: 60 }), delay: 6 }; }],
  // dc#148: 막 붙은 몬스터는 "!"로 공격을 준비 → 그 사이 방향키로 물러나면 피함
  ["v9-ready", "몬스터가 \"!\"를 띄우면 다음 턴에 때려요: 한 칸 물러나면 피해요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(2, "blog-v9ready", { l: 2, hp: 99999 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      // 오른쪽 2칸 + 왼쪽 3칸이 바닥이고 위아래도 트인 자리로 나를 옮김 (물러날 곳)
      const d = [1, 0], fit = (x, y) => [-3, -2, -1, 0, 1, 2].every(k => ok(x + k, y) && ok(x + k, y - 1) && ok(x + k, y + 1));
      if (!fit(L.px, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (fit(x, y)) { L.px = x; L.py = y; break; } }
      L.enemies = [{ ...L.enemies[0], x: L.px + 2 * d[0], y: L.py + 2 * d[1], hp: 9999, maxHp: 9999 }];
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
      localStorage.setItem("blog_dir", String(d));
    });
    const away = { "1,0": "ArrowLeft", "-1,0": "ArrowRight", "0,1": "ArrowUp", "0,-1": "ArrowDown" }[await o.page.evaluate(() => localStorage.getItem("blog_dir"))] || "ArrowLeft";
    return { ...o, frames: await recordMe(o.page, [[".", 300], [".", 1000], [away, 1900], [".", 2600], [away, 3500], [".", 4200]], 5000, { cols: 9, rows: 5, every: 70 }), delay: 7 }; }],
  // dc#149: 원거리 몬스터 — 붉은 표시(그때 3×3)와 남은 턴 → 방향키로 두 칸 벗어나면 저주 구슬이 빈 곳에 떨어짐
  ["v10-ranged", "원거리 몬스터가 붉은 곳을 노리면 두 턴 안에 벗어나요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(25, "blog-v10ranged", { l: 20, hp: 99999 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      // 오른쪽 4칸까지 + 위로 3칸이 트인 자리로 나를 옮김
      const fit = (x, y) => [-1, 0, 1, 2, 3, 4].every(k => ok(x + k, y) && ok(x + k, y - 1) && ok(x + k, y - 2) && ok(x + k, y - 3) && ok(x + k, y + 1));
      if (!fit(L.px, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (fit(x, y)) { L.px = x; L.py = y; break; } }
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      L.enemies = [{ ...base, kind: "normal", x: L.px + 4, y: L.py, hp: 99999, maxHp: 99999, ranged: true, rcd: 0, aim: null }];
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [[".", 300], ["ArrowUp", 1300], ["ArrowUp", 2200]], 3400, { cols: 9, rows: 7, every: 60 }), delay: 6 }; }],
  // dc#150: 원거리 몬스터 (한 칸) — 내 칸에 붉은 표시와 남은 턴 → 방향키로 한 칸 비키면 저주 구슬이 빈 칸에 떨어짐
  ["v11-ranged-one", "원거리 몬스터가 내 칸을 노리면 한 칸 비켜요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(25, "blog-v11ranged", { l: 20, hp: 99999 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      // 오른쪽 4칸까지 + 위로 3칸이 트인 자리로 나를 옮김
      const fit = (x, y) => [-1, 0, 1, 2, 3, 4].every(k => ok(x + k, y) && ok(x + k, y - 1) && ok(x + k, y - 2) && ok(x + k, y - 3) && ok(x + k, y + 1));
      if (!fit(L.px, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (fit(x, y)) { L.px = x; L.py = y; break; } }
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      L.enemies = [{ ...base, kind: "normal", x: L.px + 4, y: L.py, hp: 99999, maxHp: 99999, ranged: true, rcd: 0, aim: null }];
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [[".", 300], [".", 1300], ["ArrowUp", 2200]], 3400, { cols: 9, rows: 7, every: 60 }), delay: 6 }; }],
  // dc#151: 경험치 구슬 — 마력탄이 2칸 떨어진 몬스터를 잡으면 초록 구슬이 떨어지고, 한 칸 다가가면 주워서 +XP
  ["v12-xp-orb", "멀리서 잡은 몬스터의 경험치 구슬은 다가가서 주워요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(3, "blog-v12orb", { l: 3, hp: 99999, xn: 1e9 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      const fit = (x, y) => [-1, 0, 1, 2, 3].every(k => ok(x + k, y) && ok(x + k, y - 1) && ok(x + k, y + 1));
      if (!fit(L.px, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (fit(x, y)) { L.px = x; L.py = y; break; } }
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      L.enemies = [{ ...base, kind: "normal", x: L.px + 2, y: L.py, hp: 1, maxHp: 30, atk: 0, ranged: false }, { ...base, kind: "normal", x: L.px + 9, y: L.py + 9, hp: 99999, maxHp: 99999, atk: 0, ranged: false }];
      L.items = [];
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [[".", 300], [".", 900], ["ArrowRight", 1900]], 3000, { cols: 7, rows: 5, every: 60 }), delay: 6 }; }],
  // dc#152: 경험치가 많은 정예를 잡으면 구슬 여러 개가 사방으로 튀고, 걸어 다니며 주움
  ["v13-xp-burst", "경험치가 많은 몬스터는 구슬을 사방에 흩뿌려요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(30, "blog-v13burst", { l: 30, hp: 99999, xn: 1e9, x4: 1 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      const fit = (x, y) => [-1, 0, 1, 2, 3, 4].every(k => [-2, -1, 0, 1, 2].every(j => ok(x + k, y + j)));
      if (!fit(L.px, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (fit(x, y)) { L.px = x; L.py = y; break; } }
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      L.enemies = [{ ...base, kind: "elite", xp: 240, x: L.px + 2, y: L.py, hp: 1, maxHp: 300, atk: 0, ranged: false }, { ...base, kind: "normal", x: L.px + 12, y: L.py + 12, hp: 99999, maxHp: 99999, atk: 0, ranged: false }];
      L.items = [];
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [[".", 300], [".", 900], ["ArrowRight", 2000], ["ArrowUp", 2500], ["ArrowRight", 3000], ["ArrowDown", 3500], ["ArrowDown", 4000]], 4700, { cols: 9, rows: 7, every: 50 }), delay: 5 }; }],
  // dc#153: 마지막 몬스터를 쓰러뜨리면 계단이 열리며 맵에 남은 경험치 구슬이 모두 날아옴
  // dc#155: 강타 — 옆 몬스터가 내 칸을 주황으로 노림(2 → 1) → 한 칸 비키면 빈 칸을 내려침
  ["v15-smash", "옆 몬스터가 내 칸을 노리면 한 칸 비켜요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(12, "blog-v15smash", { l: 18, hp: 99999 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      const fit = (x, y) => [-2, -1, 0, 1, 2].every(k => ok(x + k, y) && ok(x + k, y - 1) && ok(x + k, y - 2) && ok(x + k, y + 1));
      if (!fit(L.px, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (fit(x, y)) { L.px = x; L.py = y; break; } }
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      L.enemies = [{ ...base, kind: "normal", x: L.px + 1, y: L.py, hp: 99999, maxHp: 99999, atk: 0, ranged: false, ready: true, smash: null }];
      L.items = []; L.fs = { ...(L.fs || {}), sc: 1 };
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [[".", 300], [".", 1300], ["ArrowUp", 2300]], 3400, { cols: 7, rows: 5, every: 60 }), delay: 6 }; }],
  // dc#155: 버티기 — HP가 낮을 때 강타를 맞으면 HP 1로 버팀(붉게 번쩍) → 옆의 빨간 회복 구슬을 주움
  ["v15-guard", "쓰러질 한 방을 버티고 회복 구슬을 주워요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(12, "blog-v15guard", { l: 18, hp: 300, mh: 2000 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      const fit = (x, y) => [-3, -2, -1, 0, 1, 2].every(k => ok(x + k, y) && ok(x + k, y - 1) && ok(x + k, y + 1));
      if (!fit(L.px, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (fit(x, y)) { L.px = x; L.py = y; break; } }
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      L.enemies = [{ ...base, kind: "elite", x: L.px + 1, y: L.py, hp: 99999, maxHp: 99999, atk: 0, ranged: false, ready: false, smash: null }];
      L.items = [{ x: L.px - 2, y: L.py, type: "heal" }]; L.fs = { ...(L.fs || {}), sc: 1, ls: 0 };
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [[".", 300], [".", 1100], [".", 1900], ["ArrowLeft", 3300]], 4300, { cols: 7, rows: 5, every: 60 }), delay: 6 }; }],
  // dc#157: 실시간 2D — 누르고 있는 동안 부드럽게 걷고(대각선도), 몬스터가 다가오고, 붙으면 저절로 때림, Space로 미끄러지듯 회피
  ["v16-live", "실시간: 누르고 있는 동안 걷고, 붙은 몬스터는 저절로 때려요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_live: "off", rl_save: save(8, "blog-v16live", { l: 14, hp: 99999 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      const fit = (x, y) => [-3, -2, -1, 0, 1, 2, 3].every(k => [-3, -2, -1, 0, 1, 2, 3].every(j => ok(x + k, y + j)));
      if (!fit(L.px, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (fit(x, y)) { L.px = x; L.py = y; break; } }
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      const m = (dx, dy, hp) => ({ ...base, kind: "normal", x: L.px + dx, y: L.py + dy, hp, maxHp: hp, atk: 1, ranged: false, ready: false, smash: null });
      L.enemies = [m(3, -2, 400), m(3, 2, 400), m(-3, 3, 400), { ...m(12, 12, 99999) }];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999 };
      localStorage.setItem("rl_live", "1");   // 턴제로 꾸민 뒤 다시 불러올 때 실시간 (실시간은 계속 저장해서 꾸민 층을 덮어씀)
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [["+ArrowRight", 200], ["+ArrowUp", 600], ["-ArrowRight", 900], ["-ArrowUp", 1150], ["+ArrowLeft", 2600], [" ", 2750], ["-ArrowLeft", 3200], ["+ArrowDown", 3600], ["-ArrowDown", 4000]], 5200, { cols: 7, rows: 5, every: 60 }), delay: 33 }; }],   // 실시간은 그릴 것이 많아 한 장에 0.3초 남짓 → 실제 빠르기로
  // dc#158: 실시간 탄환 — 보스가 둘레 12발, 정예가 세 갈래를 모았다가 쏨 → 옆으로 비켜 틈으로
  ["v17-shots", "실시간 탄환: 보스의 둘레 탄과 정예의 세 갈래를 보고 피해요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_live: "off", rl_save: save(10, "blog-v17shots", { l: 16, hp: 99999 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      const fit = (x, y) => [-4, -3, -2, -1, 0, 1, 2, 3, 4].every(k => [-3, -2, -1, 0, 1, 2, 3].every(j => ok(x + k, y + j)));
      if (!fit(L.px, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (fit(x, y)) { L.px = x; L.py = y; break; } }
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      const m = (dx, dy, o) => ({ ...base, x: L.px + dx, y: L.py + dy, hp: 99999, maxHp: 99999, atk: 1, ranged: false, ready: false, smash: null, ...o });
      L.enemies = [m(3, 0, { kind: "boss", scd: 1, pat: "fan" }), m(-4, -2, { kind: "elite", scd: 3 }), m(12, 12, { kind: "normal" })];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999 };
      localStorage.setItem("rl_live", "1");   // 턴제로 꾸민 뒤 다시 불러올 때 실시간 (실시간은 계속 저장해서 꾸민 층을 덮어씀)
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [["+ArrowDown", 1300], ["-ArrowDown", 1650], ["+ArrowLeft", 2300], ["-ArrowLeft", 2600]], 4200, { cols: 7, rows: 5, every: 40 }), delay: 45 }; }],   // 탄이 많으면 한 장에 0.4~0.5초 → 실제 빠르기로
  // dc#159: 정예·원거리가 한꺼번에 쏘지 않고 차례로 (3턴 간격) — 하나씩 보고 비킴
  ["v18-gap", "정예 셋과 원거리 몬스터가 차례로 쏘아요, 하나씩 보고 비켜요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_live: "off", rl_save: save(8, "blog-v18gap", { l: 12, hp: 99999 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      const fit = (x, y) => [-4, -3, -2, -1, 0, 1, 2, 3, 4].every(k => [-3, -2, -1, 0, 1, 2, 3].every(j => ok(x + k, y + j)));
      if (!fit(L.px, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (fit(x, y)) { L.px = x; L.py = y; break; } }
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      const m = (dx, dy, o) => ({ ...base, x: L.px + dx, y: L.py + dy, hp: 99999, maxHp: 99999, atk: 1, ranged: false, ready: false, smash: null, slow: 99, ...o });
      L.enemies = [m(4, -1, { kind: "elite", scd: 1 }), m(-4, -2, { kind: "elite", scd: 1 }), m(1, 3, { kind: "elite", scd: 1 }), m(-3, 3, { kind: "normal", ranged: true, rcd: 0 }), m(12, 12, { kind: "normal", slow: 0 })];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999 };
      localStorage.setItem("rl_live", "1");   // 턴제로 꾸민 뒤 다시 불러올 때 실시간 (v17과 같은 까닭)
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordClock(o.page, [["+ArrowUp", 900], ["-ArrowUp", 1200], ["+ArrowRight", 2100], ["-ArrowRight", 2400], ["+ArrowDown", 3400], ["-ArrowDown", 3700]], 5200, { cols: 9, rows: 7, step: 80 }), delay: 8 }; }],
  // dc#160: 실시간에서 걷는 모습 (통통·기우뚱·걷는 쪽을 봄·발밑 먼지)과 베기
  ["v19-walk", "걸으면 통통 뛰고 걷는 쪽을 봐요, 붙으면 칼을 휘둘러요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_live: "off", rl_save: save(4, "blog-v19walk", { l: 6, hp: 99999 }), "rl_inv:g:DEV": inv(g40.slice(0, 3)) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      const fit = (x, y) => [-4, -3, -2, -1, 0, 1, 2, 3, 4].every(k => [-3, -2, -1, 0, 1, 2, 3].every(j => ok(x + k, y + j)));
      if (!fit(L.px, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (fit(x, y)) { L.px = x; L.py = y; break; } }
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      L.enemies = [{ ...base, kind: "normal", x: L.px + 3, y: L.py + 2, hp: 99999, maxHp: 99999, atk: 1, ranged: false, ready: false, smash: null, slow: 99 }, { ...base, kind: "normal", x: L.px + 12, y: L.py + 12, hp: 50, maxHp: 50, slow: 99 }];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999 };
      localStorage.setItem("rl_live", "1");
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordClock(o.page, [["+ArrowLeft", 200], ["-ArrowLeft", 1100], ["+ArrowRight", 1300], ["-ArrowRight", 2700], ["+ArrowDown", 2800], ["-ArrowDown", 3300]], 4600, { cols: 8, rows: 6, step: 100 }), delay: 10 }; }],
  ["v20-free", "오른쪽으로 걷다가 위아래로 살짝 비켜 서도 그 자리 그대로 계속 걸어요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_live: "off", rl_save: save(4, "blog-v20free", { l: 6, hp: 99999 }), "rl_inv:g:DEV": inv(g40.slice(0, 3)) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      // 넓은 바닥(가로 22칸)을 만들고 위아래 두 줄에 기둥을 3칸마다: 기둥 줄을 보면 비켜 선 자리가 그대로인지 보임
      const m = L.map.split(""), x0 = Math.max(1, Math.min(L.w - 23, L.px - 3)), y0 = Math.max(5, Math.min(L.h - 6, L.py));
      for (let y = y0 - 4; y <= y0 + 4; y++) for (let x = x0; x < x0 + 22; x++) m[y * L.w + x] = "1";
      for (let x = x0 + 2; x < x0 + 22; x += 3) { m[(y0 - 2) * L.w + x] = "0"; m[(y0 + 2) * L.w + x] = "0"; }
      L.map = m.join(""); L.px = x0 + 1; L.py = y0;
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      L.enemies = [{ ...base, kind: "normal", x: 1, y: 1, hp: 50, maxHp: 50, slow: 99 }];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999 };
      localStorage.setItem("rl_live", "1");
      L.seen = Array.from(m, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return x >= x0 - 1 && x <= x0 + 22 && Math.abs(y - y0) <= 5 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordClock(o.page, [["+ArrowRight", 200], ["+ArrowUp", 700], ["-ArrowUp", 850], ["+ArrowDown", 1800], ["-ArrowDown", 2100], ["+ArrowUp", 3000], ["-ArrowUp", 3150], ["-ArrowRight", 4000]], 4800, { cols: 8, rows: 6, step: 100 }), delay: 10 }; }],
  ["v21-rank", "랭킹: 부활한 판에서 세운 층 기록에는 ♻ 부활 표시", async () => open({ file: "ranking.html", api: true, dsf: 1.4, viewport: { width: 1000, height: 640 } })],
  ["v21-revive-death", "쓰러지면: 광고를 보거나 캐시 5개로 쓰러진 자리에서 부활", async () => {
    const o = await reviveYard();
    await o.page.keyboard.press("."); await sleep(700);   // 둘러싼 몬스터에게 맞아 쓰러짐
    await o.page.locator("#revive-ad-btn").waitFor({ timeout: 5000 }).catch(() => {});
    return o; }],
  ["v21-revive", "몬스터에 둘러싸여 쓰러져도, 부활하면 그 자리에서 HP 가득 · 몬스터는 밀려나요", async () => {
    const o = await reviveYard();
    await setGrab(o.page, 9, 7);
    const frames = [], grab = async (n = 1, ms = 90) => { for (let i = 0; i < n; i++) { frames.push(await o.page.evaluate(() => window.__grab())); await sleep(ms); } };
    await grab(10);
    await o.page.keyboard.press("."); await grab(12);   // 맞아 쓰러짐
    await o.page.locator("#revive-ad-btn").click();
    await o.page.locator("#ad-modal").waitFor({ state: "visible" });
    await o.page.waitForFunction(() => !document.getElementById("ad-claim").disabled, null, { timeout: 6000 });
    await o.page.locator("#ad-claim").click();
    await o.page.waitForFunction(() => document.getElementById("death-modal").hidden, null, { timeout: 6000 });
    await grab(22);   // 그 자리에서 부활, "부활!", 몬스터는 밀려남
    return { ...o, frames, delay: 12 }; }],
  // dc#163: 축복 정리 · 각성 스킬 · 몬스터 공격 속성 · 가까운 계단
  ["v22-bless", "속성 스킬 Lv 10 다음에는 각성 스킬, 물약 장인 다음에는 완벽한 물약, 흡혈귀의 이빨도 새로", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_autogear: "1", rl_save: save(31, "blog-v22b904", { l: 30, bz: { normal: 30 }, bl: { fire: 10, ice: 4, might: 6, vigor: 5, stone: 3, brew: 5, vamp: 1 }, rl: { grail: 1 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "#bless-modal .modal" }; }],
  ["v22-relic", "보스를 쓰러뜨리면 받는 유물에 속성 저항 넷 (불·얼음·번개·독)", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_autogear: "1", rl_save: save(30, "blog-v22r9", { l: 30, bz: { normal: 30 }, pq: [{ r: 1, s: "blog-v22r9|normal|30|r" }], bl: { fire: 10, might: 6, vigor: 5 }, rl: { grail: 1 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "#bless-modal .modal" }; }],
  ["v22-awake", "각성 불의 장화(지나간 자리에 불) + 각성 전자기장(주변 몬스터의 최대 HP를 %로)", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_autogear: "1", rl_live: "off", rl_save: save(30, "blog-v22aw", { l: 30, hp: 99999, mh: 99999, bz: { normal: 30 }, bl: { fire: 10, fireAw: 8, bolt: 10, boltAw: 10 } }), "rl_inv:g:DEV": inv(g40.slice(0, 3)) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const m = L.map.split(""), x0 = Math.max(2, Math.min(L.w - 15, L.px - 6)), y0 = Math.max(5, Math.min(L.h - 6, L.py));
      for (let y = y0 - 4; y <= y0 + 4; y++) for (let x = x0; x < x0 + 13; x++) m[y * L.w + x] = "1";
      L.map = m.join(""); L.px = x0 + 2; L.py = y0;
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      const mk = (dx, dy) => ({ ...base, kind: "normal", x: x0 + dx, y: y0 + dy, hp: 5000, maxHp: 5000, atk: 1, def: 0, ranged: false, ready: false, smash: null, slow: 0 });
      L.enemies = [mk(6, -3), mk(8, 3), mk(11, -2), mk(11, 2), mk(4, 3)];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999, ls: 1 };
      localStorage.setItem("rl_live", "1");
      L.seen = Array.from(m, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return x >= x0 - 1 && x <= x0 + 13 && Math.abs(y - y0) <= 5 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordClock(o.page, [["+ArrowRight", 200], ["-ArrowRight", 1500], ["+ArrowLeft", 2600], ["-ArrowLeft", 3700]], 5600, { cols: 11, rows: 8, step: 100 }), delay: 10 }; }],
  ["v22-nelem", "10층부터 몬스터 공격에 속성: 불은 화상, 얼음은 방어력 깎기, 번개는 회피 대기, 독은 도트 피해", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_autogear: "1", rl_save: save(30, "blog-v22ne", { l: 30, hp: 3000, mh: 3000, bz: { normal: 30 }, bl: { might: 5, vigor: 5 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const m = L.map.split(""), x0 = Math.max(4, Math.min(L.w - 5, L.px)), y0 = Math.max(4, Math.min(L.h - 5, L.py));
      for (let y = y0 - 3; y <= y0 + 3; y++) for (let x = x0 - 4; x <= x0 + 4; x++) m[y * L.w + x] = "1";
      L.map = m.join(""); L.px = x0; L.py = y0;
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      const mk = (dx, dy, nel) => ({ ...base, kind: "normal", x: x0 + dx, y: y0 + dy, hp: 99999, maxHp: 99999, atk: 400, ranged: false, ready: false, smash: null, slow: 0, nel });
      L.enemies = [mk(1, 0, "fire"), mk(-1, 0, "ice"), mk(0, 1, "bolt"), mk(0, -1, "poison")];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999, ls: 1 };
      L.seen = Array.from(m, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.abs(x - x0) <= 5 && Math.abs(y - y0) <= 4 ? "1" : "0"; }).join("");
    });
    await press(o.page, [".", "."], 250); await sleep(400);
    return o; }],
  ["v22-stairs", "넓은 층에서 마지막 몬스터를 잡으면 화면 안, 너무 가깝지 않은 곳에 계단이 나와요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_autogear: "1", rl_save: save(32, "blog-v22st", { l: 30, hp: 99999, mh: 99999, bz: { normal: 32 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("."); await sleep(300);
    const key = await lastFoe(o.page);
    await o.page.keyboard.press(key); await sleep(900);
    return { ...o, shot: "#game" }; }],
  // dc#164: 가방에는 펫과 스킨만 · 펫이 지도에 남은 아이템을 주워 옴
  ["v23-bag", "가방에는 펫과 스킨만: 가장 좋은 펫을 저절로 데리고 다니고, 누르면 그 펫으로 고정", async () => {
    const pets = { have: { "troll@halloween": { g: "legend", at: 3 }, gumiho: { g: "legend", at: 1 }, orc: { g: "epic", at: 2 }, goblin: { g: "rare", at: 4 }, kobold: { g: "common", at: 5 } }, on: "troll@halloween", pin: false };
    const o = await open({ dsf: 1.4, seed: { rl_autogear: "1", rl_save: save(24, "blog-v23bag", { bz: { normal: 24 } }), "rl_inv:g:DEV": JSON.stringify({ ...JSON.parse(inv(g40)), pets }) } });
    await o.page.keyboard.press("i"); await sleep(500);
    return { ...o, shot: "#inv-modal .modal" }; }],
  ["v23-pet", "할로윈 트롤 펫(전설)이 지도에 남은 경험치 구슬·골드·장비를 대신 주워 와요", async () => {
    const pets = { have: { "troll@halloween": { g: "legend", at: 1 } }, on: "troll@halloween", pin: false };
    const o = await open({ dsf: 1.4, seed: { rl_autogear: "1", rl_live: "off", rl_save: save(24, "blog-v23pet", { l: 24, hp: 99999, mh: 99999, bz: { normal: 24 } }), "rl_inv:g:DEV": JSON.stringify({ ...JSON.parse(inv(g40.slice(0, 3))), pets }) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L, gear) => {
      const m = L.map.split(""), x0 = Math.max(6, Math.min(L.w - 7, L.px)), y0 = Math.max(5, Math.min(L.h - 6, L.py));
      for (let y = y0 - 4; y <= y0 + 4; y++) for (let x = x0 - 6; x <= x0 + 6; x++) m[y * L.w + x] = "1";
      L.map = m.join(""); L.px = x0; L.py = y0;
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      L.enemies = [{ ...base, kind: "normal", x: 1, y: 1, hp: 50, maxHp: 50, slow: 99 }];
      L.items = [[5, -3, { type: "xp", amount: 12 }], [6, 2, { type: "xp", amount: 9 }], [-5, 3, { type: "gold", amount: 140 }], [-4, -3, { type: "gear", item: gear, from: "drop" }], [3, 4, { type: "xp", amount: 8 }]]
        .map(([dx, dy, it]) => ({ x: x0 + dx, y: y0 + dy, ...it }));
      L.shop = null; L.fs = { ...(L.fs || {}), sc: 999, ls: 1 };
      localStorage.setItem("rl_live", "1");
      L.seen = Array.from(m, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.abs(x - x0) <= 7 && Math.abs(y - y0) <= 5 ? "1" : "0"; }).join("");
    }, gear(44, "golden", "blogv23")[3]);
    return { ...o, frames: await recordClock(o.page, [], 6400, { cols: 13, rows: 9, step: 100 }), delay: 10 }; }],
  // dc#165: 1층에서 탄 포탈도 마을에 파란 포탈이 생기고 그 옆에 섬
  ["v24-portal1", "1층에서 포탈을 타도 마을에 파란 포탈이 생기고, 그 옆에 서요. 1층 문으로 들어가면 맨몸으로 새 판", async () => {
    const o = await open({ dsf: 1.6, seed: { rl_bless: "on", rl_autogear: "1", rl_live: "off", rl_save: save(1, "blog-v24p1", { l: 3, g: 120, hp: 300, mh: 300 }), "rl_inv:g:DEV": inv(g40.slice(0, 4)) } });
    await o.page.keyboard.press("p"); await sleep(900);
    return { ...o, shot: "#game" }; }],
  // apacimtest.com 첫 화면 그림 (site/img, dc#167): 이벤트 장식 없이 지금 게임 그대로. 찍은 뒤 site/img로 복사
  ["site-town", "마을: 가운데 큰 던전 입구 (1층 문)", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: { rl_event: "off", rl_market: "paused", rl_tut: JSON.stringify(["intro", "enter", "dungeon"]), rl_save: save(1, "site-town", {}, { best: 1, clr: 0 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.addStyleTag({ content: "#tip, #gift-banner, #event-banner { display: none !important; }" });
    await goDoor(o.page, "start", { enter: false });
    await o.page.keyboard.down("ArrowRight"); await sleep(380); await o.page.keyboard.up("ArrowRight"); await sleep(900);
    return { ...o, shot: "#stage" }; }],
  ["site-fight", "던전: 속성 스킬로 몰려오는 몬스터와 싸우기", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_event: "off", rl_bless: "on", rl_autogear: "1", rl_live: "off", rl_tut: JSON.stringify(["intro", "enter", "dungeon"]), rl_save: save(18, "site-fight", { l: 18, hp: 2600, mh: 2600, x: 900, xn: 2400, x4: 1, bz: { normal: 18 }, bl: { fire: 6, bolt: 5, might: 3, vigor: 2 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const m = L.map.split(""), x0 = Math.max(8, Math.min(L.w - 9, L.px)), y0 = Math.max(6, Math.min(L.h - 7, L.py));
      for (let y = y0 - 5; y <= y0 + 5; y++) for (let x = x0 - 7; x <= x0 + 7; x++) m[y * L.w + x] = "1";
      L.map = m.join(""); L.px = x0; L.py = y0;
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      const mk = (dx, dy, kind = "normal") => ({ ...base, kind, x: x0 + dx, y: y0 + dy, hp: 4000, maxHp: 4000, atk: 0, def: 0, ranged: false, ready: false, smash: null, slow: 0 });
      L.enemies = [mk(2, -1), mk(2, 1), mk(-2, 2), mk(3, -3), mk(-3, -2, "elite"), mk(4, 2), mk(-1, 3)];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999, ls: 1 };
      L.seen = Array.from(m, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.abs(x - x0) <= 9 && Math.abs(y - y0) <= 7 ? "1" : "0"; }).join("");
    });
    await o.page.addStyleTag({ content: "#tip, #gift-banner, #event-banner { display: none !important; }" });
    await press(o.page, [".", ".", ".", ".", ".", "."], 420); await sleep(200);
    await o.page.addStyleTag({ content: "#status, #log { display: none !important; }" });   // 시험용으로 세운 몬스터의 피해 줄은 숨김
    await o.page.setViewportSize({ width: 1100, height: 595 });   // 아래 조작 안내 글은 빼고 지도까지
    await o.page.evaluate(() => window.scrollTo(0, document.getElementById("stats").getBoundingClientRect().top + scrollY - 8)); await sleep(300);
    return { ...o }; }],
  ["site-phone", "휴대폰: 화면을 끌어 움직이고, 톡 누르면 회피", async () => {
    const o = await open({ dsf: 2, touch: true, viewport: { width: 390, height: 844 }, seed: { rl_event: "off", rl_bless: "off", rl_autogear: "1", rl_save: save(6, "site-phone", { l: 8, hp: 99999, x: 120, xn: 400 }), "rl_inv:g:DEV": inv(g40), rl_tut: JSON.stringify(["intro", "enter", "dungeon"]) } });
    await o.page.addStyleTag({ content: "#tip, #gift-banner, #event-banner { display: none !important; }" });
    await sleep(400);
    await o.page.evaluate(() => window.scrollTo(0, document.getElementById("stats").getBoundingClientRect().top + scrollY - 8));
    await sleep(300);
    return { ...o }; }],
  ["site-bless", "새 층마다 축복 3개 중 하나를 골라요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_event: "off", rl_bless: "on", rl_autogear: "1", rl_save: save(12, "site-bless7", { l: 10, bz: { normal: 11 }, bl: { fire: 3, might: 2, vigor: 2 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "#bless-modal .modal" }; }],
  ["v14-xp-vacuum", "마지막 몬스터를 잡으면 남은 경험치 구슬이 모두 날아와요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_save: save(12, "blog-v14vac", { l: 12, hp: 99999, xn: 1e9, x4: 1 }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      const fit = (x, y) => [-4, -3, -2, -1, 0, 1, 2, 3, 4].every(k => [-3, -2, -1, 0, 1, 2, 3].every(j => ok(x + k, y + j)));
      if (!fit(L.px, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (fit(x, y)) { L.px = x; L.py = y; break; } }
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      L.enemies = [{ ...base, kind: "normal", x: L.px + 2, y: L.py, hp: 1, maxHp: 30, atk: 0, ranged: false }];
      L.items = [[-3, -2], [-4, 1], [-2, 3], [3, -3], [4, 2], [1, 3], [-1, -3], [3, 1]].map(([dx, dy], k) => ({ x: L.px + dx, y: L.py + dy, type: "xp", amount: 20, k }));
      if (L.fs) L.fs.open = false;
      L.seen = Array.from(L.map, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.max(Math.abs(x - L.px), Math.abs(y - L.py)) <= 8 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [[".", 300], [".", 900]], 2400, { cols: 11, rows: 9, every: 40 }), delay: 4 }; }],
  // dc#151: 축복 상점 — 밟으면 축복 하나를 공짜로
  ["v12-shrine", "축복 상점: 찾아가 밟으면 축복 하나를 공짜로 골라요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_save: save(4, "blog-v12shrine", { l: 8, hp: 99999, xn: 1e9, bz: { normal: 4 } }), "rl_inv:g:DEV": inv([]) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const ok = (x, y) => L.map[y * L.w + x] === "1";
      if (!ok(L.px + 1, L.py)) for (let i = 0; i < L.map.length; i++) { const x = i % L.w, y = (i / L.w) | 0; if (ok(x, y) && ok(x + 1, y)) { L.px = x; L.py = y; break; } }
      L.shop = { x: L.px + 1, y: L.py };
      L.enemies = L.enemies.filter(e => Math.abs(e.x - L.px) + Math.abs(e.y - L.py) > 6);
    });
    await o.page.keyboard.press("ArrowRight"); await sleep(900);
    return { ...o, shot: "#bless-modal .modal" }; }],
  // 마을 재배치 (dc#141): 던전 입구 → 가운데 웨이포인트 → 나이트메어 (시간 상점 없앰)
  ["town-dc141", "다시 놓은 마을 가운데: 던전 입구 오른쪽에 웨이포인트, 그 옆 나이트메어", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: { rl_market: "paused", rl_save: save(40, "blog-town141", {}, { wp: { n: [10, 20, 30], m: [10] } }), "rl_inv:g:DEV": inv(g40) } });
    await goDoor(o.page, "waypoint", { enter: false });
    await o.page.keyboard.down("ArrowLeft"); await sleep(200); await o.page.keyboard.up("ArrowLeft"); await sleep(900);
    return { ...o, shot: "#stage" }; }],
  ["v2-market", "거래소는 점검 중: 우편함은 그대로", async () => {
    const o = await open({ scene: "lobby", dsf: 1.6, seed: { rl_market: "paused", rl_save: save(40, "blog-v2town"), "rl_inv:g:DEV": inv(g40) } });
    await goDoor(o.page, "market"); await sleep(600);
    return { ...o, shot: "#market-modal .modal" }; }],
  // dc#168: 독구름·각성 역병 · 융합 스킬 · 나이트메어 강화 미사일·점프 공격
  ["v25-poison", "독구름이 몬스터 자리에 깔리고, 중독된 몬스터가 쓰러지면 역병으로 터져 옆 몬스터에게 번져요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_autogear: "1", rl_live: "off", rl_save: save(30, "blog-v25po", { l: 30, hp: 99999, mh: 99999, bz: { normal: 30 }, bl: { poison: 10, poisonAw: 10 } }), "rl_inv:g:DEV": inv(g40.slice(0, 3)) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const m = L.map.split(""), x0 = Math.max(2, Math.min(L.w - 15, L.px - 6)), y0 = Math.max(5, Math.min(L.h - 6, L.py));
      for (let y = y0 - 4; y <= y0 + 4; y++) for (let x = x0; x < x0 + 13; x++) m[y * L.w + x] = "1";
      L.map = m.join(""); L.px = x0 + 2; L.py = y0;
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      const mk = (dx, dy, hp) => ({ ...base, kind: "normal", x: x0 + dx, y: y0 + dy, hp, maxHp: 6000, atk: 1, def: 0, ranged: false, ready: false, smash: null, slow: 0 });
      L.enemies = [mk(5, 0, 300), mk(6, 1, 900), mk(6, -1, 2600), mk(7, 0, 3400), mk(8, 1, 4200), mk(8, -2, 6000), mk(10, 0, 6000)];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999, ls: 1 };
      localStorage.setItem("rl_live", "1");
      L.seen = Array.from(m, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return x >= x0 - 1 && x <= x0 + 13 && Math.abs(y - y0) <= 5 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordClock(o.page, [["+ArrowRight", 300], ["-ArrowRight", 900]], 5200, { cols: 11, rows: 7, step: 100 }), delay: 10 }; }],
  ["v25-fusion", "두 속성을 모두 Lv 10까지 올리면 융합 스킬이 축복 후보에 나와요 (6가지)", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_autogear: "1", rl_save: save(45, "blog-v25f229", { l: 40, bz: { normal: 45 }, pq: [{ s: "blog-v25f229" }], bl: { fire: 10, ice: 10, bolt: 10, poison: 10, fireAw: 4, poisonAw: 3, might: 6, vigor: 5, flamebolt: 1 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "#bless-modal .modal" }; }],
  ["v25-twin", "나이트메어 강화 미사일: 내 자리와 가던 길 2칸 앞, 두 곳을 함께 노려요 (주황 테두리)", async () => nmShot((x0, y0) => ({ ranged: true, twin: true, rcd: 9, dx: -5, dy: -3, aim: { x: x0, y: y0, t: 2, b: { x: x0 + 2, y: y0 } } }))],
  ["v25-leap", "나이트메어 점프 공격: 가던 길 2칸 앞에 보라 3×3, 2턴 뒤 뛰어내려요 — 방향을 바꾸면 피해요", async () => nmShot((x0, y0) => ({ leap: { cd: 6 }, dx: 5, dy: -3, leapAt: { x: x0 + 2, y: y0, t: 2 } }))],
  // dc#169: 1칸 독구름이 몬스터 그림에 가려 안 보였음 → 진한 바닥 + 점선 테두리 + 몬스터 위에도 옅은 안개
  ["v26-cloud", "독구름 Lv 2 (1칸): 진한 초록 바닥과 점선 테두리, 구름 속 몬스터 위에도 안개가 덮여요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_autogear: "1", rl_live: "off", rl_save: save(12, "blog-v26cl", { l: 12, hp: 99999, mh: 99999, bz: { normal: 12 }, bl: { poison: 2 } }), "rl_inv:g:DEV": inv(g40.slice(0, 2)) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const m = L.map.split(""), x0 = Math.max(5, Math.min(L.w - 6, L.px)), y0 = Math.max(4, Math.min(L.h - 5, L.py));
      for (let y = y0 - 3; y <= y0 + 3; y++) for (let x = x0 - 5; x <= x0 + 5; x++) m[y * L.w + x] = "1";
      L.map = m.join(""); L.px = x0; L.py = y0;
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      const mk = (dx, dy) => ({ ...base, kind: "normal", x: x0 + dx, y: y0 + dy, hp: 99999, maxHp: 99999, atk: 1, def: 0, ranged: false, ready: false, smash: null, slow: 0 });
      L.enemies = [mk(3, -1), mk(3, 2)];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999, ls: 1 };
      L.seen = Array.from(m, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.abs(x - x0) <= 6 && Math.abs(y - y0) <= 4 ? "1" : "0"; }).join("");
    });
    await press(o.page, [".", "."], 300); await sleep(500);
    await setGrab(o.page, 9, 6);
    const f = await o.page.evaluate(() => window.__grab());
    fs.writeFileSync(path.join(OUT, "v26-cloud.png"), Buffer.from(f.split(",")[1], "base64"));
    return { ...o, prebuilt: true }; }],
  // dc#170: 유물 12가지 · 5번까지 — 헬 5층 보스(21번째)에서도 고를 게 셋
  ["v27-relic", "헬 5층 보스를 쓰러뜨려도 유물이 셋: 새 유물 마도서 조각·사냥꾼의 표식·현자의 돌·생명의 샘, 같은 유물은 5번까지", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_autogear: "1", rl_save: save(5, "blog-v27r15", { z: "hell", l: 41, bz: { normal: 50, nm: 50, hell: 5 }, pq: [{ r: 1, s: "blog-v27r15" }], bl: { fire: 10, bolt: 10, might: 10, vigor: 10 }, rl: { hawk: 3, grail: 3, wall: 3, heart: 3, resFire: 3, resPoison: 3, resIce: 1, resBolt: 1 } }), "rl_inv:g:DEV": inv(g150) } });
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "#bless-modal .modal" }; }],
  // dc#171: 속성 칸 2개 · 축복 상점에서 속성 바꾸기
  ["v28-shrine", "축복 상점: 속성 칸이 2/2면 축복 대신 속성을 바꿀 수 있어요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_autogear: "1", rl_save: save(24, "blog-v28sh", { l: 28, bz: { normal: 24 }, pq: [{ r: 0, sh: 1, s: "blog-v28sh|normal|24|sh" }], bl: { fire: 8, fireAw: 0, bolt: 6, might: 5, vigor: 4 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "#bless-modal .modal" }; }],
  ["v28-swap", "속성 바꾸기: 화염구 Lv 8을 다른 속성으로 바꾸면 Lv 4부터", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_bless: "on", rl_autogear: "1", rl_save: save(24, "blog-v28sw", { l: 28, bz: { normal: 24 }, pq: [{ r: 0, sh: 1, s: "blog-v28sw|normal|24|sh" }], bl: { fire: 8, bolt: 6, might: 5, vigor: 4 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    await o.page.click("#bless-swap"); await sleep(200);
    await o.page.locator("#bless-cards .bless-card", { hasText: "화염구" }).click(); await sleep(300);
    return { ...o, shot: "#bless-modal .modal" }; }],
  // dc#172: 스킬 스킨 (상점 · 푸른 번개 · 번개 오라) · 점프 공격이 잘 보이게
  ["v29-shop", "상점의 스킬 스킨: 푸른 번개 · 번개 오라, 캐시 50개", async () => {
    const o = await open({ file: "shop.html", api: true, loggedIn: true });
    await o.page.locator('#skins .card[data-sku="skin_bolt_aura"] button.primary').waitFor({ timeout: 8000 }).catch(() => {}); await sleep(700);
    return { ...o, shot: "#skins-sec", nowait: true }; }],
  ["v29-aura", "번개 오라 + 푸른 번개: 캐릭터 둘레에 번개가 감기고 연쇄 번개가 파랗게", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_autogear: "1", rl_live: "off", rl_sskin_own: JSON.stringify(["skin_bolt_blue", "skin_bolt_aura"]), rl_save: save(12, "blog-v29au", { l: 14, hp: 99999, mh: 99999, bz: { normal: 12 }, bl: { bolt: 6 } }), "rl_inv:g:DEV": inv(g40.slice(0, 2)) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const m = L.map.split(""), x0 = Math.max(5, Math.min(L.w - 6, L.px)), y0 = Math.max(4, Math.min(L.h - 5, L.py));
      for (let y = y0 - 3; y <= y0 + 3; y++) for (let x = x0 - 5; x <= x0 + 5; x++) m[y * L.w + x] = "1";
      L.map = m.join(""); L.px = x0; L.py = y0;
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      const mk = (dx, dy) => ({ ...base, kind: "normal", x: x0 + dx, y: y0 + dy, hp: 99999, maxHp: 99999, atk: 0, def: 0, ranged: false, ready: false, smash: null, slow: 0 });
      L.enemies = [mk(2, -1), mk(3, 1), mk(4, -1)];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999, ls: 1 };
      L.seen = Array.from(m, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.abs(x - x0) <= 6 && Math.abs(y - y0) <= 4 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [[".", 300], [".", 1500], [".", 2700], [".", 3900]], 5000, { cols: 7, rows: 4, every: 40 }), delay: 8 }; }],
  ["v29-leap", "점프 공격: 웅크려 떨다가 큰 포물선을 그리며 내가 가는 길 앞에 쿵", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_autogear: "1", rl_live: "off", rl_save: save(12, "blog-v29lp", { l: 14, hp: 99999, mh: 99999, bz: { normal: 12 }, bl: {} }), "rl_inv:g:DEV": inv(g40.slice(0, 2)) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const m = L.map.split(""), x0 = Math.max(6, Math.min(L.w - 7, L.px)), y0 = Math.max(3, Math.min(L.h - 7, L.py));
      for (let y = y0 - 2; y <= y0 + 5; y++) for (let x = x0 - 6; x <= x0 + 6; x++) m[y * L.w + x] = "1";
      L.map = m.join(""); L.px = x0; L.py = y0;
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      L.enemies = [{ ...base, kind: "normal", x: x0 + 4, y: y0, hp: 99999, maxHp: 99999, atk: 0, def: 0, ranged: false, ready: false, smash: null, slow: 0, leap: { cd: 0 } }];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999, ls: 1 };
      L.seen = Array.from(m, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.abs(x - x0) <= 7 && y >= y0 - 3 && y <= y0 + 6 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [["ArrowDown", 300], ["ArrowDown", 1200], ["ArrowDown", 2100]], 3300, { cols: 9, rows: 6, every: 50 }), delay: 5 }; }],
  // dc#173: 이용약관 페이지
  ["v30-terms", "이용약관 페이지: 한눈에 보기와 한국어·영어·일본어 버튼", async () => {
    const o = await open({ file: "terms.html", viewport: { width: 820, height: 600 } });
    await sleep(300);
    return { ...o, nowait: true }; }],   // 화면에 보이는 맨 위만
  // dc#174: 내 플레이어 ID (디스코드 상점에 넣는 ID)
  ["v30-pid", "내 플레이어 ID 창: ID와 복사 버튼", async () => {
    const o = await open({ scene: "lobby", loggedIn: true, dsf: 1.4 });
    await o.page.locator("#pid-btn").click({ timeout: 5000 }).catch(() => {}); await sleep(300);
    return { ...o, shot: "#pid-modal .modal", nowait: true }; }],
  ["v30-pidbar", "계정 줄의 🆔 플레이어 ID 버튼", async () => {
    const o = await open({ scene: "lobby", loggedIn: true, dsf: 1.4 });
    await sleep(500);
    return { ...o, shot: "#account", nowait: true }; }],
  // dc#178: 각성 스킬이 속성 Lv 1부터 · 모든 축복이 같은 확률 → 기본 스킬과 각성 스킬 카드가 같이 나옴
  ["v31-bless", "9층 축복: 각성 불의 장화 · 각성 전자기장 · 화염구 Lv 4가 함께 나와요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_event: "off", rl_bless: "on", rl_autogear: "1", rl_save: save(9, "blog-v31b253", { l: 9, bz: { normal: 8 }, bl: { fire: 3, bolt: 2, might: 1, vigor: 1 } }), "rl_inv:g:DEV": inv(g40) } });
    await o.page.waitForSelector("#bless-modal:not([hidden])", { timeout: 5000 }).catch(() => {});
    return { ...o, shot: "#bless-modal .modal" }; }],
  ["v31-skills", "8층: 화염구 · 불의 장화 · 연쇄 번개 · 전자기장이 함께 터져요", async () => {
    const o = await open({ dsf: 1.4, seed: { rl_autogear: "1", rl_live: "off", rl_save: save(8, "blog-v31sk", { l: 12, hp: 99999, mh: 99999, bz: { normal: 8 }, bl: { fire: 5, fireAw: 4, bolt: 4, boltAw: 4 } }), "rl_inv:g:DEV": inv(g40.slice(0, 2)) } });
    await o.page.keyboard.press("."); await sleep(300);
    await editLevel(o.page, (L) => {
      const m = L.map.split(""), x0 = Math.max(6, Math.min(L.w - 7, L.px)), y0 = Math.max(4, Math.min(L.h - 5, L.py));
      for (let y = y0 - 3; y <= y0 + 3; y++) for (let x = x0 - 6; x <= x0 + 6; x++) m[y * L.w + x] = "1";
      L.map = m.join(""); L.px = x0; L.py = y0;
      const base = L.enemies.find(e => e.kind === "normal") || L.enemies[0];
      const mk = (dx, dy) => ({ ...base, kind: "normal", x: x0 + dx, y: y0 + dy, hp: 99999, maxHp: 99999, atk: 0, def: 0, ranged: false, ready: false, smash: null, slow: 0 });
      L.enemies = [mk(-2, -1), mk(-3, 1), mk(3, -1), mk(4, 1)];
      L.items = []; L.shop = null; L.fs = { ...(L.fs || {}), sc: 999, ls: 1 };
      L.seen = Array.from(m, (_, i) => { const x = i % L.w, y = (i / L.w) | 0; return Math.abs(x - x0) <= 7 && Math.abs(y - y0) <= 4 ? "1" : "0"; }).join("");
    });
    return { ...o, frames: await recordMe(o.page, [["ArrowUp", 300], ["ArrowDown", 1100], [".", 1900], [".", 2700], [".", 3500]], 4600, { cols: 7, rows: 4, every: 40 }), delay: 6 }; }],
  // dc#179: 휴대폰 던전 화면 왼쪽 위 포션 버튼 (HP가 적고 준비되면 깜빡임)
  ["v31-potbtn", "휴대폰: 화면 왼쪽 위 포션 버튼 — HP가 적으면 빨갛게 깜빡여요", async () => {
    const o = await open({ dsf: 2, touch: true, viewport: { width: 390, height: 844 }, seed: { rl_event: "off", rl_bless: "off", rl_autogear: "1", rl_live: "off", rl_save: save(6, "blog-v31pot", { l: 8, hp: 60, mh: 400, x: 120, xn: 400 }), "rl_inv:g:DEV": inv(g40.slice(0, 2)), rl_tut: JSON.stringify(["intro", "enter", "dungeon", "walk", "heal"]) } });
    await o.page.addStyleTag({ content: "#tip, #gift-banner, #event-banner, #stage-pot { animation: none !important; } #tip { display: none !important; }" });
    await sleep(500);
    return { ...o, shot: "#stage" }; }],
];

fs.mkdirSync(OUT, { recursive: true });
const done = [];
try {
  for (const [name, caption, shoot] of SCENES) {
    if (only.length && !only.some(s => name.includes(s))) continue;
    const { ctx, page, errors, shot, more = [], nowait = false, frames, delay = 4, prebuilt = false } = await shoot();
    if (prebuilt) { done.push(`${name}.png — ${caption}${errors.length ? ` (페이지 오류 ${errors.length}: ${errors[0].slice(0, 80)})` : ""}`); await ctx.close(); continue; }
    if (frames) {   // 움직이는 그림: 프레임을 이어 GIF로 (ImageMagick)
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gif-"));
      frames.forEach((f, i) => fs.writeFileSync(path.join(dir, `${String(i).padStart(3, "0")}.png`), Buffer.from(f.split(",")[1], "base64")));
      execFileSync("convert", ["-delay", String(delay), "-loop", "0", ...fs.readdirSync(dir).sort().map(f => path.join(dir, f)), "-layers", "Optimize", path.join(OUT, `${name}.gif`)]);
      fs.rmSync(dir, { recursive: true, force: true });
      done.push(`${name}.gif — ${caption} (${frames.length}프레임)${errors.length ? ` (페이지 오류 ${errors.length}: ${errors[0].slice(0, 80)})` : ""}`);
      await ctx.close();
      continue;
    }
    // shot: 그 부분만 찍기, more: 이어서 [이름, 설명, 할 일]로 더 찍기, nowait: 움직이는 순간을 바로 찍기
    const snap = (n) => (shot ? page.locator(shot).screenshot({ path: path.join(OUT, `${n}.png`), animations: "allow" }) : page.screenshot({ path: path.join(OUT, `${n}.png`) }));
    if (!nowait) await sleep(500);
    await snap(name);
    done.push(`${name}.png — ${caption}${errors.length ? ` (페이지 오류 ${errors.length}: ${errors[0].slice(0, 80)})` : ""}`);
    for (const [n, c, act] of more) { await act(page); await sleep(400); await snap(n); done.push(`${n}.png — ${c}`); }
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(done.join("\n"));
