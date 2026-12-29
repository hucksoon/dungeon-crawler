// 무료 선물 서버 테스트: 3시간마다 광고 → 아직 없는 펫 3마리 → 하나 고르기 (dc#183, 그 전 dc#105는 장비), 계정 펫 목록, 예전 장비 선물, 캐시 보너스
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import http from "node:http"; import crypto from "node:crypto"; import fs from "node:fs"; import path from "node:path";
const REPO = process.argv[2];
const DIR = path.dirname(new URL(import.meta.url).pathname) + "/php";
const req = createRequire(import.meta.url);
const I = req(path.join(REPO, "items.js")), M = req(path.join(REPO, "monsters.js"));
const DB = path.join(DIR, "bonus.sqlite"); for (const f of [DB, DB + "-wal", DB + "-shm"]) fs.rmSync(f, { force: true });
fs.writeFileSync(path.join(DIR, "config.bonus.php"), `<?php\n$c = require __DIR__ . '/config.test.php';\nreturn array_merge($c, ['db_dsn' => 'sqlite:${DB}', 'xsolla_store_url' => 'http://127.0.0.1:8111/store', 'xsolla_api_key' => 'k', 'ad_min_seconds' => 1]);\n`);
const SECRET = "bonus-secret";
const results = []; const check = (n, ok, x = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"} ${n}${x && !ok ? " — " + x : ""}`); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const mock = http.createServer((q, res) => { res.writeHead(404); res.end(); });
await new Promise(r => mock.listen(8111, "127.0.0.1", r));
const php = spawn("php", ["-S", "127.0.0.1:8110", "-t", path.join(REPO, "ranking-php")], { env: { ...process.env, RANKING_CONFIG: path.join(DIR, "config.bonus.php"), TEST_JWT_SECRET: SECRET }, stdio: ["ignore", "ignore", "pipe"] });
let phpErr = ""; php.stderr.on("data", d => phpErr += d);
await sleep(700);
const b64u = (s) => Buffer.from(s).toString("base64url");
const jwt = (sub, email) => { const h = b64u(JSON.stringify({ alg: "HS256" })), p = b64u(JSON.stringify({ sub, email, exp: Math.floor(Date.now() / 1000) + 3600, xsolla_login_project_id: "30375188-893b-4b1a-ba1b-c8ba692fa5e3" })); return `${h}.${p}.${crypto.createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`; };
async function call(route, who, body) {
  const headers = { "Content-Type": "application/json", Origin: "https://hucksoon.github.io" };
  if (who?.token) headers.Authorization = `Bearer ${who.token}`; if (who?.guest) headers["X-Guest-Id"] = who.guest;
  const r = await fetch(`http://127.0.0.1:8110/api.php?r=${route}`, { method: body === undefined ? "GET" : "POST", headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, body: j, text: t };
}
const db = () => new DatabaseSync(DB);
// 광고 보고 선물 열기 (티켓 → 최소 시간 → 열기)
async function openGift(who) { const t = (await call("ad_start", who, { kind: "bonus" })).body?.ticket; await sleep(1100); return call("bonus_open", who, { adTicket: t }); }
const G = { guest: "bonusguest-0001" };
try {
  // ---- 처음: 받을 수 있음, 게스트는 캐시 없음 ----
  const s0 = await call("bonus_status", G);
  check("guest: ready, nothing pending, no cash for guests", s0.body?.ready === true && s0.body.pending === null && s0.body.cash === null && s0.body.hours === 3, s0.text);
  check("open without an ad ticket → 403 bad_ticket", (await call("bonus_open", G, {})).body?.error === "bad_ticket");
  const tq = (await call("ad_start", G, { kind: "bonus" })).body?.ticket;
  check("open right away → ad_too_short", (await call("bonus_open", G, { adTicket: tq })).body?.error === "ad_too_short");
  await sleep(1100);
  const o1 = await call("bonus_open", G, { adTicket: tq, have: ["rat", "bat", "goblin_king", "not a pet", 7] });
  const p1 = o1.body?.pending, pets1 = p1?.offers || [];
  const okPet = (p) => M.petMonsters().includes(p.key) && p.src === M.petSrcOf(p.key) && M.petGradesFor(p.src).includes(p.g);
  check("after the ad: 3 different pets, each with its source and a grade that source can give", o1.status === 200 && pets1.length === 3 && new Set(pets1.map(p => p.key)).size === 3 && pets1.every(okPet), o1.text.slice(0, 300));
  check("pets this device already has (sent by the game) are left out", pets1.every(p => !["rat", "bat", "goblin_king"].includes(p.key)), JSON.stringify(pets1));
  check("one boss/named slot, two regular monsters", pets1.filter(p => p.src !== "elite").length === 1 && pets1.filter(p => p.src === "elite").length === 2, JSON.stringify(pets1));
  const s1 = await call("bonus_status", G);
  check("status: pending, not ready", s1.body.pending?.id === p1.id && s1.body.ready === false);
  check("opening again returns the same pending gift (no ad needed)", (await call("bonus_open", G, {})).body?.pending?.id === p1.id);
  check("bad pick → 400", (await call("bonus_pick", G, { id: p1.id, pick: 5 })).status === 400);
  check("someone else can't pick it → 404", (await call("bonus_pick", { guest: "bonusguest-other" }, { id: p1.id, pick: 0 })).status === 404);
  const k1 = await call("bonus_pick", G, { id: p1.id, pick: 1 });
  check("pick #2 → that pet, guest gets no cash and no account pet list (kept on the device)", k1.status === 200 && JSON.stringify(k1.body.pet) === JSON.stringify(p1.offers[1]) && k1.body.cash === 0 && !k1.body.pets, k1.text);
  check("guest pet is not stored on the server", db().prepare("SELECT COUNT(*) n FROM pets").get().n === 0);
  check("pick again → 404", (await call("bonus_pick", G, { id: p1.id, pick: 0 })).status === 404);
  const s2 = await call("bonus_status", G);
  check("after picking: not ready, next gift 3 hours after opening", s2.body.ready === false && s2.body.pending === null && Math.abs(s2.body.nextAt - (p1.createdAt + 3 * 3600000)) < 2000, s2.text);
  const tw = (await call("ad_start", G, { kind: "bonus" })).body?.ticket; await sleep(1100);
  check("before 3 hours → 429 bonus_wait", (await call("bonus_open", G, { adTicket: tw })).body?.error === "bonus_wait");
  // 3시간이 지났다고 치면 다시
  db().prepare("UPDATE bonus_offers SET created_at = created_at - ?").run(3 * 3600000 + 1000);
  check("3 hours later → ready again", (await call("bonus_status", G)).body.ready === true);
  // 게스트가 받은 펫은 로그인하면 그대로 올라감 (pet_claim이 떨어뜨린 종류·등급을 인정)
  const GU = { token: jwt("bonus-guest-later", "gl@example.com") };
  const up = await call("pet_claim", GU, k1.body.pet);
  check("guest's gift pet uploads to the account after logging in (pet_claim accepts it)", up.status === 200 && up.body.have?.[k1.body.pet.key]?.g === k1.body.pet.g, up.text);

  // ---- 로그인 사용자: 고르면 계정 펫 목록에 바로 ----
  const U0 = { token: jwt("bonus-pet-user", "pu@example.com") }, U0key = () => db().prepare("SELECT pkey FROM pets WHERE pet_key = 'troll'").get()?.pkey;
  await call("pet_claim", U0, { key: "troll", g: "common", src: "elite" });
  const ou = await openGift(U0), pu = ou.body?.pending?.offers || [];
  check("user: pets already on the account are left out", pu.length === 3 && !pu.some(p => p.key === "troll"), JSON.stringify(pu));
  // 선물을 연 뒤 던전에서 그 펫을 얻음 → 그 펫은 고를 수 없고(409 have) 다른 펫은 됨
  db().prepare("INSERT INTO pets (pkey, pet_key, grade, src, day, got_at) VALUES (?, ?, ?, ?, ?, ?)").run(U0key(), pu[0].key, M.petGradesFor(pu[0].src)[0], pu[0].src, "2026-12-24", Date.now());
  check("user: a pet got in the dungeon after opening → 409 have, gift still pending", (await call("bonus_pick", U0, { id: ou.body.pending.id, pick: 0 })).body?.error === "have" && (await call("bonus_status", U0)).body.pending?.id === ou.body.pending.id);
  const ku = await call("bonus_pick", U0, { id: ou.body.pending.id, pick: 2 });
  const row = db().prepare("SELECT grade, src FROM pets WHERE pkey = ? AND pet_key = ?").get(U0key(), pu[2].key);
  check("user: picked pet goes straight into the account pet list (grade and source kept), list returned", ku.status === 200 && row?.grade === pu[2].g && row.src === pu[2].src && ku.body.pets?.have?.[pu[2].key]?.g === pu[2].g, ku.text);

  // ---- 펫을 거의/모두 모음 ----
  const all = M.petMonsters(), G3 = { guest: "bonusguest-0003" };
  const t3 = (await call("ad_start", G3, { kind: "bonus" })).body?.ticket; await sleep(1100);
  const left1 = await call("bonus_open", G3, { adTicket: t3, have: all.filter(id => id !== "wolf") });
  check("only one pet left → a gift with just that pet", left1.body?.pending?.offers?.length === 1 && left1.body.pending.offers[0].key === "wolf", left1.text.slice(0, 200));
  db().prepare("UPDATE bonus_offers SET picked = 0, created_at = created_at - ?").run(3 * 3600000 + 1000);
  const t4 = (await call("ad_start", G3, { kind: "bonus" })).body?.ticket; await sleep(1100);
  check("every pet collected → 409 pets_complete", (await call("bonus_open", G3, { adTicket: t4, have: all })).body?.error === "pets_complete");
  check("JS rule gives the same counts (3 / 1 / none)", M.giftPets([]).length === 3 && M.giftPets(all.filter(id => id !== "wolf"))[0]?.key === "wolf" && M.giftPets(all).length === 0);

  // ---- 예전 장비 선물 (dc#183 전) ----
  const G4 = { guest: "bonusguest-0004" };
  const o4 = await openGift(G4);   // 선물을 연 뒤, 그 선물을 예전 장비 선물 모양으로 바꿔 둠
  db().prepare("UPDATE bonus_offers SET tier = 'normal', offers = ? WHERE id = ?").run(JSON.stringify([{ seed: "bonus|0123456789abcdef|e1|s0_1", src: "boss", lvl: 1, v: 4, enh: 0, r: 8, id: "x" }]), o4.body.pending.id);
  const s4 = await call("bonus_status", G4);
  check("an old gear gift not picked yet turns into a pet gift (same gift, no new ad)", s4.body.pending?.id === o4.body.pending.id && s4.body.pending.offers.length === 3 && s4.body.pending.offers.every(okPet), s4.text.slice(0, 300));
  check("…and can be picked as a pet", (await call("bonus_pick", G4, { id: o4.body.pending.id, pick: 0 })).body?.pet?.key === s4.body.pending.offers[0].key);

  // ---- 로그인 사용자: 10% 확률로 캐시 1~3개가 우편함으로 ----
  let cashSeen = 0, cashOk = true, mailOk = true, tries = 0;
  for (let i = 0; i < 80 && !cashSeen; i++) {   // 10% 확률: 80번 안에 한 번도 없을 확률 0.02%
    const U = { token: jwt(`bonus-user-${i}`, `u${i}@example.com`) };
    const st = await call("bonus_status", U);
    if (i === 0) check("signed-in user: status shows the cash chance (10%, 1~3)", st.body.cash?.chance === 0.1 && st.body.cash.min === 1 && st.body.cash.max === 3, st.text);
    const o = await openGift(U); tries++;
    const k = await call("bonus_pick", U, { id: o.body.pending.id, pick: 2 });
    if (i === 0) check("signed-in user: pick works", k.status === 200 && !!k.body.pet, k.text.slice(0, 300) + " | " + o.text.slice(0, 200));
    if (k.body.cash) {
      cashSeen = k.body.cash;
      cashOk = k.body.cash >= 1 && k.body.cash <= 3;
      const m = db().prepare("SELECT * FROM mail WHERE kind = 'gift' AND cash > 0").all();
      mailOk = m.length === 1 && m[0].cash === k.body.cash && k.body.mail === 1;
    }
  }
  check(`cash bonus happens sometimes (got ◆${cashSeen} after ${tries} gifts), 1~3, sent to the mailbox`, cashSeen > 0 && cashOk && mailOk);
  // ---- 펫을 모두 모은 로그인 사용자: 캐시 1~3개 카드 (dc#184) ----
  const UA = { token: jwt("bonus-all-pets", "ap@example.com") };
  await call("pet_claim", UA, { key: "rat", g: "common", src: "elite" });
  const UAkey = db().prepare("SELECT pkey FROM pets WHERE pet_key = 'rat' ORDER BY got_at DESC LIMIT 1").get().pkey;
  // 서버 목록에 아직 없는 펫이 있으면 게임이 "다 있어요"라고 보내도 펫을 줌 (캐시를 have로 받을 수 없게)
  const tf = (await call("ad_start", UA, { kind: "bonus" })).body?.ticket; await sleep(1100);
  const fake = await call("bonus_open", UA, { adTicket: tf, have: all });
  check("user who only claims to have every pet still gets pets, not cash", fake.body?.pending?.offers?.length === 3 && fake.body.pending.offers.every(okPet), fake.text.slice(0, 300));
  // 고르기 전에 던전에서 펫을 모두 모음 → 그 선물이 캐시 카드로 바뀜
  const insPet = db().prepare("INSERT OR IGNORE INTO pets (pkey, pet_key, grade, src, day, got_at) VALUES (?, ?, ?, ?, ?, ?)");
  for (const id of all) insPet.run(UAkey, id, M.petGradesFor(M.petSrcOf(id))[0], M.petSrcOf(id), "2026-12-29", Date.now());
  const sa = await call("bonus_status", UA), ca = sa.body?.pending?.offers || [];
  check("pending pet gift turns into one cash card (1~3) once every pet is on the account", sa.body.pending?.id === fake.body.pending.id && ca.length === 1 && ca[0].cash >= 1 && ca[0].cash <= 3 && sa.body.cash?.done?.join() === "1,3", sa.text.slice(0, 300));
  const mailBefore = db().prepare("SELECT COUNT(*) n FROM mail WHERE owner_key = ?").get(UAkey).n;
  const kc = await call("bonus_pick", UA, { id: sa.body.pending.id, pick: 0 });
  const cm = db().prepare("SELECT * FROM mail WHERE owner_key = ? ORDER BY rowid DESC LIMIT 1").get(UAkey);
  check("picking the cash card sends that cash to the mailbox, no pet added", kc.status === 200 && kc.body.cash === ca[0].cash && kc.body.pet === null && cm?.cash === ca[0].cash && db().prepare("SELECT COUNT(*) n FROM mail WHERE owner_key = ?").get(UAkey).n === mailBefore + 1 && Object.keys(kc.body.pets?.have || {}).length === all.length, kc.text.slice(0, 300));
  check("cash card can't be picked twice → 404", (await call("bonus_pick", UA, { id: sa.body.pending.id, pick: 0 })).status === 404);
  db().prepare("UPDATE bonus_offers SET created_at = created_at - ? WHERE pkey = ?").run(3 * 3600000 + 1000, UAkey);
  const oa = await openGift(UA), oc = oa.body?.pending?.offers || [];
  check("next gift after collecting every pet: one cash card again (ad watched)", oa.status === 200 && oc.length === 1 && oc[0].cash >= 1 && oc[0].cash <= 3, oa.text.slice(0, 300));
  check("no raw guest ids stored", !JSON.stringify(db().prepare("SELECT * FROM bonus_offers").all()).includes("bonusguest"));
  check("no PHP errors", !/Fatal|Warning|Parse error/.test(phpErr), phpErr.slice(0, 300));
} finally { php.kill(); mock.close(); }
const pass = results.filter(Boolean).length;
console.log(`\n${pass}/${results.length} passed`);
process.exit(pass === results.length ? 0 : 1);
