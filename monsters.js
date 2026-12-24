// 몬스터 규칙: 종류, 출현 층, 정예, 보스, 황금 고블린.
// 게임(index.html), 도감, 문서 생성기(tools/gen-monster-docs.mjs)가 모두 이 파일을 읽는다.
// 브라우저(window.RLMonsters)와 Node(require) 양쪽에서 쓸 수 있게 작성.
(function (root) {
  "use strict";

  // 다국어 (i18n.js가 있으면 그 언어, 없으면 한국어 원문)
  const I18N = () => (root && root.RLI18N) || (typeof globalThis !== "undefined" && globalThis.RLI18N) || null;
  const tx = (key, ko, ...a) => { const L = I18N(); return L ? L.tx(key, ko, ...a) : (typeof ko === "function" ? ko(...a) : ko); };

  // from~until 층에서 나옴. 그 층에 나올 수 있는 종류 중 뒤(강한) 종류일수록 2배씩 자주 나옴
  const MONSTERS = [
    { id: "rat",        ch: "r", name: "쥐",          color: "#a58b6f", hp: 3,  atk: 1,  def: 0, xp: 2,  from: 1,  until: 5 },
    { id: "bat",        ch: "b", name: "박쥐",        color: "#9a9ab5", hp: 4,  atk: 2,  def: 0, xp: 3,  from: 1,  until: 6 },
    { id: "kobold",     ch: "k", name: "코볼트",      color: "#c9a26b", hp: 5,  atk: 2,  def: 0, xp: 4,  from: 2,  until: 7 },
    { id: "goblin",     ch: "g", name: "고블린",      color: "#7bce6b", hp: 6,  atk: 2,  def: 1, xp: 5,  from: 2,  until: 8 },
    { id: "skeleton",   ch: "s", name: "해골 병사",   color: "#e8e2cf", hp: 8,  atk: 3,  def: 1, xp: 7,  from: 3,  until: 10 },
    { id: "zombie",     ch: "z", name: "좀비",        color: "#8fa86b", hp: 12, atk: 3,  def: 1, xp: 8,  from: 4,  until: 11 },
    { id: "orc",        ch: "o", name: "오크",        color: "#5fae4e", hp: 10, atk: 3,  def: 1, xp: 9,  from: 4,  until: 12 },
    { id: "wolf",       ch: "w", name: "늑대",        color: "#b0b0b0", hp: 11, atk: 4,  def: 1, xp: 10, from: 5,  until: 12 },
    { id: "spider",     ch: "S", name: "거대 거미",   color: "#a0522d", hp: 13, atk: 5,  def: 2, xp: 13, from: 6,  until: 14 },
    { id: "troll",      ch: "T", name: "트롤",        color: "#9b7bce", hp: 16, atk: 5,  def: 2, xp: 16, from: 6,  until: 15 },
    { id: "harpy",      ch: "h", name: "하피",        color: "#e39bd1", hp: 14, atk: 6,  def: 2, xp: 18, from: 7,  until: 16 },
    { id: "wraith",     ch: "W", name: "망령",        color: "#7fd0e8", hp: 18, atk: 7,  def: 3, xp: 22, from: 8,  until: 18 },
    { id: "dark_knight", ch: "A", name: "암흑 기사",  color: "#6f7fa8", hp: 22, atk: 8,  def: 4, xp: 27, from: 9,  until: 20 },
    { id: "minotaur",   ch: "M", name: "미노타우로스", color: "#c8743c", hp: 28, atk: 9,  def: 4, xp: 32, from: 10, until: 22 },
    { id: "chimera",    ch: "C", name: "키메라",      color: "#d4a83c", hp: 26, atk: 10, def: 4, xp: 36, from: 11, until: 24 },
    { id: "lich",       ch: "L", name: "리치",        color: "#c27bff", hp: 24, atk: 12, def: 5, xp: 42, from: 12, until: 30 },
    { id: "fire_spirit", ch: "E", name: "화염 정령", color: "#ff8a3d", hp: 30, atk: 12, def: 6, xp: 48, from: 13, until: 34 },
    { id: "vampire",    ch: "V", name: "뱀파이어",    color: "#d23c5a", hp: 32, atk: 13, def: 6, xp: 52, from: 14, until: 38 },
    { id: "drake",      ch: "D", name: "어린 드래곤", color: "#ff6b4a", hp: 40, atk: 14, def: 7, xp: 60, from: 15, until: 42 },
    { id: "hydra",      ch: "H", name: "히드라",      color: "#3cc8a0", hp: 50, atk: 16, def: 8, xp: 75, from: 17, until: 50 },
    // 18층부터: 깊은 층을 위한 몬스터. 강해지는 건 대부분 층 보정이 맡고, 기본 능력치는 히드라 언저리에서 천천히 오름
    // (한 번에 너무 세지면 지금 깊은 층에 있는 사람이 갑자기 막히므로). 몇몇은 단단하거나(골렘·베히모스) 아프게(밴시·스펙터) 때림
    { id: "ghoul",      ch: "u", name: "구울",        color: "#9fb07a", hp: 46, atk: 15, def: 7,  xp: 78,  from: 18, until: 40 },
    { id: "basilisk",   ch: "B", name: "바실리스크",  color: "#8bc34a", hp: 50, atk: 15, def: 8,  xp: 82,  from: 20, until: 44 },
    { id: "gargoyle",   ch: "Y", name: "가고일",      color: "#8d99ae", hp: 48, atk: 15, def: 10, xp: 86,  from: 22, until: 48 },
    { id: "naga",       ch: "N", name: "나가",        color: "#26a69a", hp: 50, atk: 17, def: 7,  xp: 90,  from: 25, until: 52 },
    { id: "wyvern",     ch: "y", name: "와이번",      color: "#e07a5f", hp: 54, atk: 16, def: 8,  xp: 95,  from: 28, until: 56 },
    { id: "death_knight", ch: "X", name: "데스 나이트", color: "#7986cb", hp: 56, atk: 17, def: 9, xp: 100, from: 31, until: 60 },
    { id: "banshee",    ch: "n", name: "밴시",        color: "#b39ddb", hp: 48, atk: 19, def: 7,  xp: 105, from: 34, until: 64 },
    { id: "golem",      ch: "R", name: "바위 골렘",   color: "#a1887f", hp: 66, atk: 15, def: 11, xp: 110, from: 37, until: 68 },
    { id: "manticore",  ch: "m", name: "만티코어",    color: "#ef6c00", hp: 56, atk: 18, def: 9,  xp: 116, from: 40, until: 72 },
    { id: "frost_giant", ch: "F", name: "서리 거인",  color: "#81d4fa", hp: 62, atk: 18, def: 9,  xp: 122, from: 44, until: 78 },
    { id: "specter",    ch: "p", name: "스펙터",      color: "#cfd8dc", hp: 52, atk: 20, def: 8,  xp: 128, from: 48, until: 84 },
    { id: "demon",      ch: "U", name: "악마",        color: "#e53935", hp: 58, atk: 19, def: 9,  xp: 134, from: 52, until: 90 },
    { id: "behemoth",   ch: "Q", name: "베히모스",    color: "#8d6e63", hp: 70, atk: 17, def: 12, xp: 140, from: 56, until: 96 },
    { id: "kraken",     ch: "q", name: "크라켄",      color: "#42a5f5", hp: 62, atk: 19, def: 10, xp: 146, from: 60, until: 102 },
    { id: "phoenix",    ch: "P", name: "불사조",      color: "#ffa726", hp: 58, atk: 21, def: 9,  xp: 152, from: 65, until: 110 },
    { id: "shadow_dragon", ch: "Z", name: "그림자 드래곤", color: "#78909c", hp: 64, atk: 20, def: 10, xp: 158, from: 70 },
    { id: "archdemon",  ch: "J", name: "대악마",      color: "#c62828", hp: 64, atk: 21, def: 10, xp: 164, from: 78 },
    { id: "titan",      ch: "I", name: "타이탄",      color: "#fdd835", hp: 72, atk: 20, def: 11, xp: 170, from: 86 },
    { id: "void_lord",  ch: "v", name: "공허의 군주", color: "#9575cd", hp: 64, atk: 22, def: 10, xp: 176, from: 95 },
    { id: "ancient_dragon", ch: "d", name: "고룡",    color: "#ff5252", hp: 70, atk: 22, def: 11, xp: 185, from: 105 },
  ];

  // 층 보정: 같은 몬스터도 깊은 층일수록 강해짐. from층부터 n = 층 − from + 1 단계
  //   HP × (1 + hp × n), 공격력 × (1 + atk × n), 방어력 + 내림(def × n)
  // 몬스터가 플레이어를 때릴 때 방어력은 비율로 줄임: 피해 = 공격 × 2공격 / (2공격 + 방어력)
  const DEFENSE_K = 2;
  const FLOOR = { from: 3, hp: 0.2, atk: 0.15, def: 0.4 };
  const floorScale = (d) => {
    const n = Math.max(0, d - FLOOR.from + 1);
    return { hp: 1 + FLOOR.hp * n, atk: 1 + FLOOR.atk * n, def: Math.floor(FLOOR.def * n) };
  };

  // 방어력이 공격력과 같으면 피해 2/3, 2배면 1/2, 4배면 1/3. 방어력이 아무리 높아도 최소 1
  // 공격이 0이면 (테스트 몬스터 등) 0/0이 되지 않게 최소 피해 1
  const damageToPlayer = (atk, def) => (atk > 0 ? Math.max(1, Math.round(atk * DEFENSE_K * atk / (DEFENSE_K * atk + Math.max(0, def)))) : 1);

  // 정예: 2층부터 8%, 층마다 1%p씩 올라 최대 20%
  const ELITE = { from: 2, base: 0.08, perFloor: 0.01, max: 0.2, hpMul: 2, atkMul: 1.5, defAdd: 1, xpMul: 3 };

  // 보스: 5층마다 계단 방에서 계단을 지킴. 준비된 보스를 다 지나면 마지막 보스가 5층마다 30%씩 강해짐
  const BOSS_EVERY = 5;
  // 일반 던전 최대 층: 이 층 보스를 쓰러뜨리면 완료 → 로비로, 포탈 문으로 같은 층의 새 구역에 들어가 계속 파밍
  // 아이템은 얻은 층이 레벨이라 이 층보다 강한 아이템은 나오지 않음. 그 뒤는 나이트메어 던전
  // (150층 → 75층: 끝까지 가는 시간을 1/4로 줄이고, 대신 드롭을 늘려 75층까지 예전 150층만큼 좋은 장비가 나오게 함)
  // (75층 → 50층, dc#98: 층 수만 줄이고 강함·아이템 레벨·골드는 예전 75층 곡선을 그대로 압축. 새 층 n = 예전 1.5n층 수준 (effLevel),
  //  새 50층 = 예전 75층. 보스는 그대로 5층마다. 한 판에 만나는 몬스터가 2/3라 장비 드롭 ×1.5 (index.html NORMAL_DROP_MUL))
  const MAX_FLOOR = 50;
  // 랭킹 기록값: 최대 층 보스까지 쓰러뜨리면 MAX_FLOOR + 1 ("50층 완료")
  const CLEAR_STAGE = MAX_FLOOR + 1;
  // 일반 던전 층 → 강함·아이템 레벨에 쓰는 레벨 (예전 75층 곡선). 나이트메어·헬·골드 던전은 이 레벨(75) 위에서 시작
  const EFF_MAX = 75;
  const effLevel = (d) => Math.min(EFF_MAX, Math.round(d * EFF_MAX / MAX_FLOOR));
  // 골드 던전 (일반 던전 완료 후, 로비 나이트메어 옆): 75층과 같은 몬스터·보스가 있는 한 층.
  // 보스를 쓰러뜨리고 계단을 밟으면 완료 보상 = 75레벨 레전더리 고대 굴리기 rewardRolls번 비용 (items.js에서 계산)
  // 장비·보물·황금 고블린은 나오지 않음. presence: 접속자 목록에 보내는 층 번호 (2000 + 층)
  const GOLD_DUNGEON = { floor: EFF_MAX, rewardRolls: 20, presence: 2000 };   // 75 = 예전 75층(지금 50층)과 같은 난이도
  const BOSS_SCALE = 0.3;
  const BOSS_COLOR = "#ff5a5a";
  const BOSSES = [
    { id: "goblin_king", ch: "G", name: "고블린 왕",   hp: 45,  atk: 6,  def: 2, xp: 60 },
    { id: "ogre_chief",  ch: "O", name: "오우거 족장", hp: 90,  atk: 10, def: 4, xp: 140 },
    { id: "lich_lord",   ch: "K", name: "리치 군주",   hp: 150, atk: 15, def: 7, xp: 260 },
  ];

  // 황금 고블린: 2층부터 층마다 12% 확률로 1마리. 공격하지 않고 플레이어에게서 달아나며,
  // 처음 보인 뒤 정해진 턴이 지나면 도망침. 방어력은 그 층 몬스터 중 가장 높은 방어력 + defAdd
  // 등급: 깊은 층에서는 정예(10층부터)와 왕(30층부터)이 나옴. 더 단단하고, 더 빨리 도망치고,
  //   맞고 살아남으면 확률로 연막을 터뜨려 순간이동함. 대신 장비를 더 많이 떨어뜨림
  //   moves: [n, m] = m턴에 n번 움직임. blink: 맞았을 때 순간이동 확률, blinkRange: 순간이동 거리
  const GOLDEN = {
    id: "golden_goblin", ch: "g", name: "황금 고블린", color: "#ffd700",
    from: 2, chance: 0.2, defAdd: 2, blinkRange: [4, 7],
    // HP: 6 + 층, 또는 그 층에서 가장 튼튼한 몬스터 HP(층 보정 포함)의 절반 중 큰 쪽 (깊은 층에서 한 방에 잡히지 않게)
    hp: (d) => 6 + d,
    hpOfPool: 0.5,
    xp: (d) => 10 + d * 4,
    ranks: {
      normal: { name: "황금 고블린",      from: 2,  chance: 1,    hpMul: 1, defAdd: 0, fleeTurns: 24, moves: [1, 2], blink: 0,    drops: 2, goldMul: 1, xpMul: 1 },
      elite:  { name: "정예 황금 고블린", from: 10, chance: 0.3,  hpMul: 3, defAdd: 2, fleeTurns: 20, moves: [1, 2], blink: 0.3,  drops: 3, goldMul: 2, xpMul: 2 },
      king:   { name: "황금 고블린 왕",   from: 30, chance: 0.12, hpMul: 6, defAdd: 4, fleeTurns: 16, moves: [2, 3], blink: 0.5,  drops: 4, goldMul: 4, xpMul: 4 },
    },
  };
  // 그 층에 나올 황금 고블린 등급. 왕 → 정예 → 보통 순서로 확률을 봄 (30층부터 왕 12%, 정예 30%)
  function goldenRank(d, rand) {
    const R = GOLDEN.ranks;
    const r = rand();
    const king = d >= R.king.from ? R.king.chance : 0;
    if (r < king) return "king";
    if (d >= R.elite.from && r < king + R.elite.chance) return "elite";
    return "normal";
  }

  // 골드: 바닥의 골드 더미와 몬스터 처치로 얻음. 층이 깊을수록 많아짐 (층 배율 = 1 + 0.15 × (층 − 1))
  // 범위 [최소, 최대]에서 무작위로 정한 뒤 층 배율을 곱함. 장비의 "골드 획득 +%"는 그 위에 더해짐
  const GOLD = {
    perFloor: 0.15,
    piles: { count: [2, 4], amount: [2, 8] },
    kill: { normal: [1, 2], elite: [6, 12], boss: [50, 80], golden: [20, 30] },
  };
  const goldMultiplier = (d) => 1 + GOLD.perFloor * (d - 1);
  function rollGold(range, d, rand) {
    const [lo, hi] = range;
    return Math.round((lo + Math.floor(rand() * (hi - lo + 1))) * goldMultiplier(d));
  }

  function pool(d) {
    return MONSTERS.filter(m => d >= m.from && d <= (m.until ?? Infinity));
  }

  // 그 층의 출현 비율 [{ monster, p }]
  function spawnRates(d) {
    const list = pool(d);
    const total = 2 ** list.length - 1;
    return list.map((m, i) => ({ monster: m, p: 2 ** i / total }));
  }

  // rand: 0 이상 1 미만을 돌려주는 함수
  function pickType(d, rand) {
    let r = rand();
    const rates = spawnRates(d);
    for (const { monster, p } of rates) {
      if ((r -= p) < 0) return monster;
    }
    return rates[rates.length - 1].monster;
  }

  const eliteChance = (d) => (d < ELITE.from ? 0 : Math.min(ELITE.max, ELITE.base + (d - ELITE.from) * ELITE.perFloor));

  // d: 지금 층 (층 보정을 적용)
  function makeMonster(t, kind = "normal", d = 1) {
    const f = floorScale(d);
    const m = {
      id: t.id, ch: t.ch, name: t.name, color: t.color, kind,
      hp: Math.round(t.hp * f.hp), atk: Math.round(t.atk * f.atk), def: t.def + f.def, xp: t.xp,
    };
    if (kind === "elite") {
      Object.assign(m, {
        name: tx("mon.elite", (n) => `정예 ${n}`, t.name),
        hp: m.hp * ELITE.hpMul,
        atk: Math.ceil(m.atk * ELITE.atkMul),
        def: m.def + ELITE.defAdd,
        xp: t.xp * ELITE.xpMul,
      });
    }
    m.maxHp = m.hp;
    return m;
  }

  const isBossFloor = (d) => d > 0 && d % BOSS_EVERY === 0;

  // 계단: 플레이어 주변 이 거리(가로 칸 + 세로 칸) 안에 몬스터가 있으면 내려갈 수 없음
  const STAIRS_BLOCK_RADIUS = 4;

  // d: 보스 층 (어느 보스인지), lvl: 강함을 정하는 레벨 (일반 던전은 effLevel(d), dc#98)
  function makeBoss(d, lvl = d) {
    const i = d / BOSS_EVERY - 1, il = lvl / BOSS_EVERY - 1;
    const base = BOSSES[Math.min(i, BOSSES.length - 1)];
    const scale = 1 + BOSS_SCALE * Math.max(0, il - (BOSSES.length - 1));
    // 보스도 일반 몬스터와 같은 층 보정을 받음
    const f = floorScale(lvl);
    const stat = (v, mul = 1) => Math.round(v * scale * mul);
    const hp = stat(base.hp, f.hp);
    return {
      id: base.id, ch: base.ch, name: base.name, color: BOSS_COLOR, kind: "boss",
      hp, maxHp: hp, atk: stat(base.atk, f.atk), def: stat(base.def) + f.def, xp: stat(base.xp),
    };
  }

  // ---- 일반 던전 깊이 배율 (정식 v2, dc#140) ----
  // 축복·자동 장비로 일반 던전이 너무 쉬워서(1층부터 한 판으로 끝까지 97%) 깊을수록 HP·공격력을 더: 1층 ×1 → 50층 ×(1 + ramp)
  // ramp는 시뮬레이션으로 끝까지 약 75%가 되게 (tools/sim-v2.mjs: 1.3 → 86%, 1.34 → 76%, 1.4 → 70%, 1.5 → 39%). 쓰러지는 곳은 대부분 41~50층
  //   dc#142: 속성 스킬 축복(화염구·얼음 폭발·연쇄 번개)이 생겨 1.34면 98% → 2.22 (시뮬레이션: 2.2 → 79%, 2.22 → 76~78%, 2.25 → 70%, 2.5 → 43%)
  //   속성 축복을 고르는 판 기준 (후보에 나오면 고름, 한 판 합쳐 10번까지). 속성 축복을 하나도 안 고르면 31~40층에서 거의 모두 쓰러짐
  //   dc#143: 넓은 지역(층의 몬스터를 모두 잡음 · 보스는 부하와 함께) · 레벨이 더 쉽게 오르고 레벨 업마다 축복 · 속성 축복 Lv 10 → 2.22면 96%
  //     → 4.4 (시뮬레이션: 4 → 88%, 4.3 → 79%, 4.4 → 73~74%, 4.6 → 56%, 5 → 26%). 속성 축복을 안 고르면 여전히 11~30층에서 쓰러짐
  //   dc#146: 몬스터 무리(×2, 경험치·드롭 절반) · 처음부터 마력탄 · 첫 레벨 업에 속성 스킬 → 4.4면 81% → 4.6
  //   dc#153: 레벨 경험치 ×4(dc#152)와 속성 스킬 범위 상한으로 48%가 되어 4.6 → 4.2 (4.3 → 59%, 4.1 → 78%, 300판 4.2 → 69%)
  //   dc#155 "너무 쉬워 긴장감이 없음": 시뮬레이션·실제 게임 봇 모두 1~30층은 몬스터 한 대가 최대 HP의 3~4%라 거의 안 아프고(HP 50% 아래로 내려가는 층 1~6%),
  //     41~50층에서 갑자기 벽. 그래서 강타(크지만 피할 수 있는 한 방) · 회복 구슬 · 버티기를 넣고 보통 공격 ×0.8, 그리고
  //     hp: 몬스터 HP × (1층 ×1 → hpEase층에 걸쳐 hp까지): 오래 버텨 붙어 싸우는 시간이 늘고 그 사이 강타가 옴
  //     atkCurve: 공격력의 깊이 배율만 앞쪽 층부터 세게 ((층 비율)^atkCurve, 50층은 그대로 ×5.2). 1~atkEase층은 차츰 (1층 ×1, 2층 ×1.22, 6층 ×2.9)
  //     → 시뮬레이션 300판: 끝까지 69~72% (전 63%) · HP 50% 아래로 내려가는 층 1~10층 3% → 8~13%, 11~20층 1% → 29%, 21~30층 6% → 60%, 31~40층 16% → 69%
  //       (HP ×1.5 → 78%, ×1.6 → 81%, ×1.7 → 69~72%. 공격력 곡선 없이 HP만 올리면 끝까지 비율만 바뀌고 긴장감은 그대로 1~6%)
  //     curve: HP 깊이 배율 곡선 (1 = 고르게. 1보다 작게도 시험했지만 앞쪽 HP만 늘어 긴장감은 안 늘었음)
  // dc#168: 더 좋은 장비로 바꿔 낄 때 강화를 절반만 이어받게 되어(items.js inheritEnh) 일반 50층 이어가기 60% → 0% → ramp 4.2 → 2.85 (300판 약 60%)
  // dc#170: 새 유물 넷·유물 5번까지·깊은 던전 경험치로 일반 74% → ramp 2.85 → 3.0 (500판 약 58%)
  // dc#171: 속성 칸 2개 · 층 축복은 3층마다로 축복이 크게 줄어 ramp 3.0 → 1.37 (조합 맞추기로 불·번개·독을 올린 뒤, 500판 약 60%)
  // dc#178: 각성 스킬이 속성 Lv 1부터 · 모든 축복이 같은 확률 · 레벨이 빨리 오르고 레벨 업마다 축복이라 일반 100% → ramp 1.37 → 2.5 (500판 약 59%)
  const NORMAL = { ramp: 2.5, curve: 1, hp: 1.7, hpEase: 5, atkCurve: 0.35, atkEase: 5 };
  // 나이트메어·헬 몬스터 HP·공격력에 더 곱함 (dc#142, 속성 스킬 축복 뒤 시뮬레이션 300판: 이어가기 나이트메어 약 90% · 헬 약 45%)
  //   없으면 둘 다 100%. 나이트메어 ×2 / ×1.45 → 11%, ×1.6 / ×1.3 → 87~92%. 헬 ×1.6 / ×1.35 → 11%, ×1.43 / ×1.23 → 43~47%, ×1.4 / ×1.2 → 60~65%
  //   헬 몬스터는 나이트메어 50층 몬스터를 바탕으로 만들지만 나이트메어 배율은 곱하지 않음 (헬 배율만). 끝이 없는 구멍(헬 바탕)도 헬 배율
  //   dc#143: 위의 규칙 변화로 둘 다 99%가 되어 한 번 더 곱함: 나이트메어 ×1.2 (×1.15 → 96%, ×1.3 → 70%), 헬 ×1.2 (×1.15 → 66%, ×1.3 → 9%)
  //     → 이어가기 나이트메어 92% · 헬 44% (300판)
  //   dc#146: 위 변화로 나이트메어 96% · 헬 62% → 나이트메어 ×1.05, 헬 ×1.04
  //   dc#153: 같은 이유로 나이트메어 80% · 헬 30% → 둘 다 ×0.96 (300판 83% · 44%, ×0.93이면 94% · 60%)
  //   dc#155: 강타·회복 구슬·버티기로 나이트메어 100% · 헬 90%라 HP만 나이트메어 ×1.6 (×1.5 → 89%, ×1.8 → 74%), 헬 ×1.5 (×1.8 → 13%)
  //   dc#163: 넓은 눈·숨 고르기·황금 손을 빼서 고르는 축복이 모두 쓸모 있는 것이 되니 이어가기 나이트메어 99% · 헬 94% (옛 규칙 83% · 40%)
  //     → 나이트메어 HP ×1.3·공격 ×1.12, 헬 HP ×1.2·공격 ×1.15 (×1.3·×1.15 / ×1.2·×1.15면 77% · 47%, ×1.2·×1.1이면 나이트메어 93%)
  //   dc#168: 나이트메어 몬스터 수 늘림(1층 50 → 90)·입구 배율 없앰·강화 미사일·점프 공격 + 내 쪽 독구름·역병·융합 스킬·속성 상한 없앰·강화 절반 이어받기
  //     → 그대로면 이어가기 나이트메어 42% · 헬 100% → 나이트메어 HP ×0.72·공격 ×0.9, 헬 HP ×2.5·공격 ×1.5
  //     (500판: 일반 약 59% · 나이트메어 약 71% · 헬 약 58%, 헬 전에 각성 마스터가 하나라도 있는 판 약 86~91%)
  //   dc#170: 새 유물 넷·유물 5번까지·나이트메어·헬 경험치가 층마다 늘어 끝 레벨 나이트메어 38 → 40 · 헬 39 → 46 → 이어가기 나이트메어 90% · 헬 100%
  //     → 나이트메어 HP ×1.5, 헬 HP ×1.5·공격 ×1.12 (500판: 일반 약 58% · 나이트메어 약 72% · 헬 약 53%)
  //   dc#171: 속성 칸 2개 · 층 축복 3층마다 (헬까지 축복 약 200번 → 약 100번) + 조합 맞추기(얼음 느려짐 확률, 불·번개·독·융합 셋 올림)
  //     → 나이트메어 HP ×0.49·공격 ×0.72, 헬 HP ×0.28·공격 ×0.54 (아무 두 속성 500판: 일반 약 60% · 나이트메어 약 70% · 헬 약 50%)
  //   dc#178: 축복·레벨이 빨라져 이어가기 나이트메어 97% · 헬 96% → 나이트메어 hp 2.16 → 2.7 · atk 1.14 → 1.38, 헬 hp 3.2 → 3.9 · atk 1.54 → 1.78 (예전처럼 약 55% · 50%)
  const V2 = { nightmare: { hp: 2.7, atk: 1.38 }, hell: { hp: 3.9, atk: 1.78 } };
  // 몬스터 무리 (dc#146, 넓은 광장): 한 층 몬스터 수 ×count, 대신 한 마리당 경험치 ×xp · 장비 드롭 확률 ×drop · 처치 골드 ×gold
  //   (한 층에서 얻는 총량은 거의 그대로, 더 많이 싸움). 보스는 그대로. 끝이 없는 구멍·예전 방 던전은 곱하지 않음
  const SWARM = { count: 2, xp: 0.5, drop: 0.5, gold: 0.5 };
  // 원거리 몬스터 (dc#149): 일반 던전 from층부터 (나이트메어·헬은 처음부터) 몬스터 일부(share, 깊은 던전 deepShare)가
  //   붙지 않고 keep~range칸 거리에서 every턴마다 "저주 구슬"을 던짐. 던지기 전 windup턴 동안 내가 선 칸(radius 0 = 한 칸, dc#150: 3×3은 거의 못 피해서)에
  //   붉은 표시와 남은 턴 (3D는 한 턴이 0.5초라 windup3d턴 = 약 1.5초) → 그 사이 표시 밖으로 나가거나 회피(무적)면 빗나감. 맞으면 공격력 ×mul — 붙어서 매 턴 때리는 것보다 드물어서 한 방이 셈 (시뮬레이션: 절반 피하면 원거리 없을 때와 비슷). 내 속성 스킬과 다른 진홍색
  //   liveFrom (dc#159): 실시간(2D·3D)이면 이 층부터 — 날아오는 한 발을 보고 비키는 연습을 앞쪽 층부터 (턴제는 from층 그대로)
  //   liveShare (dc#160): 실시간 일반 던전은 liveFrom(2)층부터 비율이 층마다 늘어남 (2층 lo → 50층 hi). 원거리 한 발은 맞아도 잘 안 죽어서 수로 압박
  const RANGED = { from: 20, liveFrom: 2, share: 0.2, deepShare: 0.25, liveShare: { lo: 0.1, hi: 0.4, to: 50 }, range: 5, keep: 3, every: 4, windup: 2, windup3d: 3, radius: 0, mul: 2, color: "#ff2e4d" };
  // 실시간 더 세게 (dc#160): 실시간 일반 던전 몬스터(보스·황금 고블린 빼고) HP·공격력 × (탄 피해도 공격력에서 나오니 같이 셈)
  //   봇으로 재 보니 잘함·보통 모두 50층까지 깸 → 실시간은 피할 수 있는 만큼 더 세게. 턴제·나이트메어·헬·구멍은 그대로
  //   ease: 1층은 ×1에서 ease층까지 차츰 (1층부터 세면 레벨 1·HP 16으로 1~2층에서 쓰러짐)
  const LIVE_HARD = { hp: 1.35, atk: 1.25, ease: 8 };
  // 일반 던전 몬스터의 공격 속성 (dc#163): from층부터 일부 몬스터의 공격에 속성이 붙음 (보스·황금 고블린 빼고). 비율은 from층 lo → to층 hi
  //   불: 화상 (맞은 피해 × burn.mul을 burn.every턴마다 burn.ticks번) · 독: 비슷한 도트 (poison, 턴마다) · 얼음: 내 방어력 −shred% (turns턴, 최대 max%)
  //   번개: 회피 대기 +1턴 (최대 max턴 더). 내 속성 저항(유물)% 만큼 덜 받음 (번개는 저항%의 확률로 막음)
  //   화상·독은 맞은 피해(방어력으로 줄어든 뒤) 기준: 몬스터 공격력 기준이면 방어력을 무시해서 깊은 층에서는 도트가 맞은 피해보다 아팠음
  const NORMAL_ELEM = {
    //   시뮬레이션 (tools/sim-v2.mjs 200판): 속성 없음 64% → 이 값(약하게) 57~63%. 화상·독을 두 배로 해도 56%라 세기보다 있고 없고가 큼
    from: 10, lo: 0.05, hi: 0.3, to: 50, list: ["fire", "ice", "bolt", "poison"],
    burn: { ticks: 5, every: 2, mul: 0.15 }, poison: { ticks: 6, every: 1, mul: 0.1 },
    ice: { shred: 10, turns: 4, max: 20 }, bolt: { dodgeCd: 1, max: 1 },
    names: { fire: "불", ice: "얼음", bolt: "번개", poison: "독" }, colors: { fire: "#ff7a3d", ice: "#6fd3ff", bolt: "#ffe14d", poison: "#7ddc4a" },
  };
  // 펫 (dc#164): 정예·보스·네임드를 쓰러뜨리면 낮은 확률로 그 몬스터가 펫이 됨 (작게 나를 따라다님)
  //   이벤트 중이면 그 이벤트 모습(할로윈이면 마녀 모자)을 그대로 가져가고 등급이 한 단계 위 (그때만 얻는 펫)
  //   같은 펫(같은 몬스터·같은 모습)은 다시 나오지 않음. 데리고 다니면 지도에 남은 아이템(회복 구슬 빼고)을 대신 주워 옴
  //   등급: range = 내 둘레 몇 칸 안의 아이템을 주우러 가는지 (전설은 지도 전체), speed = 한 턴에 걷는 칸
  //   drop: 떨어뜨릴 확률 (일반 던전 한 판 50층에 정예 약 1,240마리·보스 10마리 → 처음 한 판에 1~2마리), odds: 떨어뜨린 몬스터별 등급 비율
  const PETS = {
    drop: { elite: 0.001, boss: 0.03, named: 0.1 },
    grades: {
      common: { name: "일반", range: 4, speed: 1, color: "#cfd6e4" },
      rare: { name: "희귀", range: 7, speed: 2, color: "#5aa9ff" },
      epic: { name: "영웅", range: 11, speed: 2, color: "#c06bff" },
      legend: { name: "전설", range: 99, speed: 3, color: "#ffcf5c" },
    },
    odds: { elite: { common: 70, rare: 25, epic: 5 }, boss: { rare: 45, epic: 40, legend: 15 }, named: { epic: 40, legend: 60 } },
    skins: { halloween: { prefix: "hw_", name: "할로윈", icon: "🎃" } },   // 이벤트 모습 (그림 이름 앞에 붙는 것)
    scale: 0.6,
  };
  const PET_GRADES = Object.keys(PETS.grades);
  // 쓰러뜨린 몬스터가 펫을 떨어뜨릴 수 있는 종류: "named" | "boss" | "elite" | null (황금 고블린·분신은 없음)
  const petSource = (m) => (!m || m.kind === "golden" || m.clone ? null : m.named || Object.values(NAMED.bosses).some(b => b.id === m.id) ? "named" : m.kind === "boss" ? "boss" : m.kind === "elite" ? "elite" : null);
  const petDropChance = (m) => PETS.drop[petSource(m)] || 0;
  // 펫 이름표: "고블린" · 이벤트 모습이면 "고블린@halloween"
  const petKey = (id, skin = null) => (skin && PETS.skins[skin] ? `${id}@${skin}` : id);
  const parsePetKey = (key) => { const [id, skin] = String(key).split("@"); return { id, skin: PETS.skins[skin] ? skin : null }; };
  const petSprite = (key) => { const { id, skin } = parsePetKey(key); return skin ? PETS.skins[skin].prefix + id : `mon_${id}`; };
  const petName = (key) => { const { id, skin } = parsePetKey(key); const n = nameOf({ id, kind: "normal" }) || id; return skin ? tx(`pet.skin.${skin}`, (k, b) => `${k} ${b}`, `${PETS.skins[skin].icon} ${tx(`pet.skinName.${skin}`, PETS.skins[skin].name)}`, n) : n; };
  const gradeUp = (g, n = 1) => PET_GRADES[Math.min(PET_GRADES.length - 1, PET_GRADES.indexOf(g) + n)];
  // 등급 뽑기 (이벤트 모습이면 한 단계 위)
  function rollPetGrade(src, rand, event = false) {
    const odds = Object.entries(PETS.odds[src] || PETS.odds.elite), total = odds.reduce((a, [, w]) => a + w, 0);
    let x = rand() * total, g = odds[odds.length - 1][0];
    for (const [k, w] of odds) { if ((x -= w) < 0) { g = k; break; } }
    return event ? gradeUp(g) : g;
  }
  const petGrade = (g) => PETS.grades[g] || PETS.grades.common;
  // 펫이 될 수 있는 몬스터 id (서버 ranking-php/pets.php PET_MONSTERS와 같아야 함, pets-api-test가 비교)
  const petMonsters = () => [...new Set([...MONSTERS.map(m => m.id), ...BOSSES.map(b => b.id), ...Object.values(NAMED.bosses).map(b => b.id)])];
  // 떨어뜨린 종류(src)에서 나올 수 있는 등급 (이벤트 모습이면 한 단계 위). 서버도 같은 규칙으로 확인
  const petGradesFor = (src, event = false) => Object.keys(PETS.odds[src] || {}).map(g => (event ? gradeUp(g) : g));
  const gradeRank = (g) => PET_GRADES.indexOf(g);
  // 몬스터 id → 그 펫을 떨어뜨리는 종류 (네임드 · 보스 · 그 밖은 정예)
  const petSrcOf = (id) => (Object.values(NAMED.bosses).some(b => b.id === id) ? "named" : BOSSES.some(b => b.id === id) ? "boss" : "elite");
  // 무료 선물 펫 (dc#183): 광고를 보면 아직 없는 펫 중 3마리를 보여 주고 1마리를 고름. 한 칸은 보스·네임드, 두 칸은 보통 몬스터
  //   등급은 그 몬스터를 쓰러뜨렸을 때와 같은 등급표 (rollPetGrade). 한쪽이 다 모이면 다른 쪽으로 채우고, 모두 모으면 빈 목록
  //   서버 ranking-php/bonus.php bonus_pets와 같은 규칙 (이벤트 모습 펫은 선물로 나오지 않음)
  const GIFT_PETS = { count: 3, big: 1 };
  function giftPets(have, rand = Math.random) {
    const own = new Set(have), ids = petMonsters().filter(id => !own.has(id));
    const big = ids.filter(id => petSrcOf(id) !== "elite"), small = ids.filter(id => petSrcOf(id) === "elite"), out = [];
    for (let k = 0; k < GIFT_PETS.count; k++) {
      const want = k < GIFT_PETS.big ? big : small, pool = want.length ? want : want === big ? small : big;
      if (!pool.length) break;
      const id = pool.splice(Math.floor(rand() * pool.length), 1)[0], src = petSrcOf(id);
      out.push({ key: id, g: rollPetGrade(src, rand), src });
    }
    return out;
  }
  const normalElemShare = (f) => (f < NORMAL_ELEM.from ? 0 : NORMAL_ELEM.lo + (NORMAL_ELEM.hi - NORMAL_ELEM.lo) * Math.min(1, (f - NORMAL_ELEM.from) / (NORMAL_ELEM.to - NORMAL_ELEM.from)));
  const liveHardMul = (n) => { const k = Math.max(0, Math.min(1, (n - 1) / (LIVE_HARD.ease - 1))); return { hp: 1 + (LIVE_HARD.hp - 1) * k, atk: 1 + (LIVE_HARD.atk - 1) * k }; };
  // 실시간 일반 던전 n층의 원거리 몬스터 비율 (2층 10% → 26층 25% → 50층 40%)
  const rangedLiveShare = (n) => { const L = RANGED.liveShare, k = Math.max(0, Math.min(1, (n - RANGED.liveFrom) / (L.to - RANGED.liveFrom))); return L.lo + (L.hi - L.lo) * k; };
  // 강타 (dc#155, 새 규칙): 긴장감은 "조금씩 꾸준히 깎이는 체력"보다 "가끔 오는 크지만 피할 수 있는 한 방"에서 나옴.
  //   붙어 있는 근접 몬스터(원거리·황금 고블린·이무기 빼고)가 every턴(붙어 있는 턴만 셈, 층 처음은 start턴)마다 한 마리씩
  //   내가 선 칸을 노려 windup턴(3D windup3d턴) 동안 주황 표시 → 그 칸에 그대로 있으면 최대 HP × pct (받는 피해 감소만 적용, 방패로 못 막음)
  //   한 칸만 옮기거나 회피하면 0. 보스·정예가 붙어 있으면 그쪽이 먼저. 일반 던전 1~early층은 pct가 절반에서 차츰 올라감
  //   대신 보통 공격은 × hitMul (평소에는 덜 아프게)
  const SMASH = { every: 5, start: 3, windup: 2, windup3d: 3, pct: { normal: 0.3, elite: 0.4, boss: 0.5 }, early: 6, hitMul: 0.8, color: "#ff8c1a" };
  const smashPct = (kind, f, deep) => SMASH.pct[kind === "boss" ? "boss" : kind === "elite" ? "elite" : "normal"] * (deep ? 1 : Math.min(1, 0.5 + 0.5 * (Math.max(1, f) - 1) / (SMASH.early - 1)));
  // 위기에서 되살아날 길 (dc#155, 새 규칙)
  //   회복 구슬: HP가 below 아래일 때 몬스터를 쓰러뜨리면 chance(정예·보스 big) 확률로 빨간 구슬. 주우면 최대 HP × heal
  //   버티기: 층마다 한 번, 쓰러질 피해를 받으면 HP 1로 남고 그 턴의 남은 피해는 막음 + 회피·포션 바로 준비
  const RESCUE = { below: 0.5, chance: 0.3, big: 1, heal: 0.15, color: "#ff4d6d" };
  // 실시간 탄환 (dc#158, 실시간 2D·3D에서만. 턴제는 지금처럼 칸 표시): 화면을 실제로 날아가는 구슬. 몸(반지름 0.3칸)에 닿으면 맞고, 벽에 닿으면 사라짐
  //   쏘기 전 windup턴 동안 몬스터가 모아 쏘는 표시(빛나는 고리 + 겨누는 선) → 쏘는 순간 내 자리를 향해. 옆으로 비키거나 회피(무적)면 안 맞음
  //   speed: 초당 칸 (내 걸음 3칸보다 빠르지만 3~5칸 떨어져 있으면 0.6~1초 걸림), r: 구슬 반지름(칸), life: 초, range: 이 칸 안에서 보일 때만 쏨
  //   ranged: 원거리 몬스터 (칸에 떨어지는 저주 구슬 대신) 하나를 곧게 · every턴마다
  //   elite: from층부터 정예가 가끔 세 갈래 (부채꼴 spread 라디안) · boss: 보스·네임드가 부채꼴(fan)과 둘레 전체(ring)를 번갈아
  //   mul: 몬스터 공격력 × (방어력으로 줄어듦, 받는 피해 감소 적용)
  //   gap (dc#159): 한 층 전체에서 정예·원거리가 새로 모으기 시작하는 건 gap턴에 한 번만 (보스·네임드는 빼고, 보스가 모으면 그 뒤 gap턴도 쉼)
  //     깊은 층은 몬스터·정예가 많아 한 층 300발(초당 5발)까지 쏟아짐 → 하나하나 보고 피할 수 있는 양으로
  //   deep (dc#159): 일반 던전 from층부터 to층까지 탄 한 발의 공격력이 ×1 → ×mul로 (탄이 줄어든 만큼 한 발이 더 아픔. 실시간 봇: 31~45층에서 체력이 반도 안 깎였음)
  const shotDeepMul = (n) => 1 + (SHOTS.deep.mul - 1) * Math.max(0, Math.min(1, (n - SHOTS.deep.from) / (SHOTS.deep.to - SHOTS.deep.from)));
  const SHOTS = {
    speed: 5, r: 0.22, life: 3, range: 7, gap: 3, deep: { from: 20, to: 50, mul: 1.5 },
    ranged: { every: 4, windup: 2, mul: 2, color: "#ff2e4d" },
    elite: { from: 3, every: 7, windup: 2, n: 3, spread: 0.3, mul: 0.8, color: "#ffcf5c" },
    boss: { every: 5, windup: 2, fan: { n: 5, spread: 0.26, mul: 0.8 }, ring: { n: 12, mul: 0.6 }, color: "#c77dff" },
  };
  const v2mul = (m, k) => { const hp = Math.round(m.hp * k.hp); return { ...m, hp, maxHp: hp, atk: Math.round(m.atk * k.atk) }; };
  const normalMul = (n, c = NORMAL.curve, ease = 0) => 1 + NORMAL.ramp * Math.pow((Math.max(1, Math.min(MAX_FLOOR, n)) - 1) / (MAX_FLOOR - 1), c) * (ease ? Math.min(1, (Math.max(1, n) - 1) / ease) : 1);
  const normalAtkMul = (n) => normalMul(n, NORMAL.atkCurve, NORMAL.atkEase);
  const normalHpMul = (n) => normalMul(n) * (1 + (NORMAL.hp - 1) * (NORMAL.hpEase ? Math.min(1, (Math.max(1, n) - 1) / NORMAL.hpEase) : 1));
  // n: 일반 던전 층 (1~50). 강함은 effLevel(n) 레벨 × 깊이 배율
  function makeNormal(t, kind, n) {
    const m = makeMonster(t, kind, effLevel(n));
    const hp = Math.round(m.hp * normalHpMul(n));
    return { ...m, hp, maxHp: hp, atk: Math.round(m.atk * normalAtkMul(n)) };
  }
  function makeNormalBoss(n) {
    const b = makeBoss(n, effLevel(n));
    const hp = Math.round(b.hp * normalHpMul(n));
    return { ...b, hp, maxHp: hp, atk: Math.round(b.atk * normalAtkMul(n)) };
  }

  // ---- 나이트메어 던전: 일반 던전(최대 층)을 완료하고 v4 이후 장비만 낀 사람이 들어가는 50층 던전 ----
  // 몬스터 = 최대 층(75층) 몬스터 × 배율 × 층 배율. 아이템 레벨 = 75 + 나이트메어 층 (76~125)
  // 층 배율 = 1 + 2% × (층 − 1) + 0.3% × (층 − 1)²: 앞쪽 층은 천천히, 깊을수록 가파르게 (5층 ×1.13, 10층 ×1.42, 25층 ×3.2, 50층 ×9.2)
  // 배율은 시뮬레이션으로 맞춤 (나이트메어 아이템 공격력·방어력·HP ×3, items.js NM_POWER와 함께):
  //   보통 나이트메어 장비(1~5층에서 얻은 것 중 부위별로 고름, +4)로 5층 보스를 잡을 수 있게 (무기가 괜찮으면 쓰러질 확률 0%)
  //   잘 맞춘 장비(+10)는 40층까지 꾸준히, 50층에서 벽 (보스 4%, 몬스터 3마리 21%)
  //   예전(일반 ×1.6·HP ×4, 보스 공격 ×1.1·HP ×2.5, 층마다 9%)은 보통 장비로 1층 보스에게도 거의 쓰러졌음
  // 몬스터에 속성이 붙으면서(3단계) 일반·정예 공격 배율 2 → 1.6: 75층 장비로 들어가도 한 층 포션이 속성 전과 비슷하게(약 4~6개).
  // 보스 공격 1.3 → 1.1: 포션을 마시는 데 한 턴이 드는 것까지 넣고 다시 보니 1층 보스에게 3번 중 1번 쓰러짐 → 1.1이면 4%, 50층 9%
  const NIGHTMARE = {
    floors: 50, perFloor: 0.02, perFloor2: 0.003, base: EFF_MAX, itemBase: EFF_MAX,
    // 공격력만 층 배율의 제곱 항을 낮게 (HP는 perFloor2 그대로): 40층 ×6.3 → ×4.8, 50층 ×9.2 → ×6.8
    // 장비는 아이템 레벨만큼만(완만하게) 강해져서, 고대 장비로도 40층에서 몰려오는 몬스터에게 100% 쓰러졌음 (시뮬레이션)
    atkPerFloor2: 0.002,
    // 한 층 몬스터 수 (dc#168): 1층 START마리에서 층마다 perFloor마리씩 늘어 max까지 (±3). 헬·구멍은 예전 그대로 (HELL.monsters)
    //   예전(1층 20 → 41층부터 50)은 일반 던전 50층(무리 ×2)보다 적어서 나이트메어로 넘어가면 오히려 쉬워졌음
    monsters: { start: 50, perFloor: 0.8, max: 90, spread: 3 },
    // dc#54: 방어력이 올라가면 내 피해가 약 4% 줄고, 한 번에 덜 때리는 만큼 흡혈도 덜 들어옴 → HP × 0.96·공격력 × 0.98로 맞춤
    //   (2.5·1.0·1.5·0.6 → 2.4·0.98·1.44·0.588). 시뮬레이션: 나이트메어 50층 추천 27% → 26%, 헬 50층 레전더리 15% → 13%, 턴은 그대로
    //   헬 몬스터도 이걸 바탕으로 만들어서 같이 바뀜
    hp: 2.4, atk: 0.98, bossHp: 1.44, bossAtk: 0.588,
    // 방어력 (dc#54): 일반 75층 방어력(약 40)에 × def × 공격력 층 배율 → 플레이어 공격력의 약 10% (전에는 40으로 멈춰 있어서 거의 소용없었음)
    def: 1.8,
    // 골드 배율: 몬스터 처치(보스·황금 고블린 포함) ×3, 바닥의 골드 더미($) ×8
    // 예전에는 한 층 몬스터가 일반 75층보다 적어서 나이트메어 한 층 골드(약 1,000~4,600)가 75층 한 층(약 5,300)보다 적었음
    // → 1층 약 3,900, 10층 7,700, 25층 10,700, 50층 15,300, 1~50층 합계 약 42만 (일반 1~75층 한 번 약 13만)
    // floor: 층 돌파 보상 — 계단을 밟아 다음 층으로 갈 때(50층은 완료할 때) 그 층 나이트메어 레전더리 상점 가격 × floor
    //   (몬스터가 적은 앞쪽 층도 확실히 모이게: 1층 약 5,100 ~ 50층 약 8,000. 5층 보스까지 누적 약 4만 9천)
    gold: { kill: 3, pile: 8, floor: 0.75 },
    clearStage: 51,     // 랭킹 기록값: 50층 보스까지 쓰러뜨리면 51 ("50층 완료")
    presence: 1000,     // 로비 접속자 목록에 보내는 층: 1000 + 나이트메어 층 (일반 층과 구분)
    // 입구 (정식 v2, dc#140): 마을에서 새로 들어오면 축복이 0개라 1~until층은 HP·공격·방어 × (from → 1)로 천천히 (시뮬레이션 tools/sim-v2.mjs)
    //   dc#168: 나이트메어는 일반 50층을 깨고 "이어가기"로만 들어와서 축복을 그대로 가져옴 → 입구 배율 없음 (from 1)
    entry: { until: 10, from: 1 },
    // 나이트메어 몬스터 기술 (dc#168, 나이트메어에서만)
    //   twin: 원거리 몬스터 중 share만큼은 강화 미사일 2개 — 턴제는 내 자리와 내가 가던 쪽 ahead칸 앞을 함께 조준 (한 곳마다 저주 구슬 × mul),
    //         실시간은 탄 2발을 spread만큼 벌려서 (한 발 × mul)
    //   leap: 근접 몬스터 중 share(정예 eliteShare)만큼은 점프 공격 — every턴마다 range칸 거리면 내가 가는 길(내 자리에서 가던 쪽 ahead칸)을 노려
    //         windup턴(실시간 windup3d) 뒤 그 칸으로 뛰어내림. 착지 칸 둘레 radius칸 안이면 최대 HP × pct (받는 피해 감소만, 방패로 못 막음)
    //         dc#172: 실시간은 기다리는 동안 내가 더 멀리 가니 ahead3d칸 앞을 노림 (예전 2칸이면 늘 내 뒤에 떨어짐).
    //         뛰는 모습: 기다리는 동안 웅크려 떨고, 떨어질 때 fly ms 동안 큰 포물선으로 날아가 쿵
    skills: {
      twin: { share: 0.5, mul: 1.4, ahead: 2, spread: 0.22, color: "#ff6a00" },
      leap: { share: 0.15, eliteShare: 0.3, every: 6, range: [3, 6], ahead: 2, ahead3d: 4, windup: 2, windup3d: 3, fly: 520, radius: 1, pct: { normal: 0.1, elite: 0.15 }, color: "#b06bff" },
    },
  };
  // 입구 배율: 1층 from에서 until층까지 고르게 올라 그 뒤 1
  const entryMul = (entry, n) => (n > entry.until ? 1 : entry.from + (1 - entry.from) * (Math.max(1, n) - 1) / entry.until);
  // 둘러싸임 방어: 플레이어 주변 8칸에 몬스터가 from마리 이상 붙어 있으면 받는 피해(방어력으로 줄어든 뒤) −per × (수 − from + 1), 최대 max
  // (3마리 −8% … 8마리 −40%). 몬스터가 계속 몰려오면 흡혈·포션으로 버틸 수 없어서 고대 장비로도 나이트메어 40층에서 쓰러졌음
  const CROWD = { from: 3, per: 0.08, max: 0.4 };
  const crowdCut = (n) => (n >= CROWD.from ? Math.min(CROWD.max, (n - CROWD.from + 1) * CROWD.per) : 0);

  // ---- 속성: 불·얼음·번개 ----
  // 나이트메어 몬스터·보스는 속성을 하나씩 가짐. 플레이어는 나이트메어 아이템의 속성 피해(items.js ELEMENT_LINES)로 같은 효과를 냄
  // 불: 맞으면 화상 — 10턴 동안 2턴마다 1/10 피해. 다시 맞으면 남은 횟수만 처음으로(갱신, 2턴 박자는 그대로)
  // 얼음: 맞으면 25% 확률로 4턴 동안 느려짐(2턴에 한 번만 행동). 풀리면 4턴 동안은 다시 안 걸림. 얼음 저항은 걸릴 확률을 줄임
  // 번개: 플레이어의 번개는 맞은 몬스터에서 가까운 몬스터 2마리에게 차례로 튕김(공격력 × 1/3, 한 마리에 한 번).
  //       몬스터의 번개는 플레이어에게 한 번 더 튕겨서 2번 맞음 (두 번째는 1/3 피해, 번개 저항으로 줄어듦)
  // 피해의 기준: 플레이어가 걸면 플레이어 공격력, 몬스터가 걸면 그 공격이 실제로 들어간 피해(방어력으로 줄어든 뒤).
  //   몬스터 공격력 그대로면 방어력을 무시해서 너무 아팠음 (시뮬레이션: 입장 장비로 한 층 포션 4개 → 17개)
  // 저항은 화상·튕김 피해와 얼음 확률을 줄이고, 속성마다 최대 75%
  const ELEMENTS = {
    list: ["fire", "ice", "bolt"],
    names: { fire: "불", ice: "얼음", bolt: "번개" },
    prefix: { fire: "불꽃", ice: "서리", bolt: "번개" },    // 몬스터 이름 앞에: 악몽의 불꽃 대악마
    colors: { fire: "#ff7a3d", ice: "#6fd3ff", bolt: "#ffe14d" },
    burn: { ticks: 5, every: 2, mul: 0.1 },
    ice: { chance: 0.25, turns: 4, immune: 4 },
    bolt: { mul: 1 / 3, jumps: 2, range: 3 },
    resCap: 75,
    // 던전마다 내 속성 저항 감소 (dc#54): 장비 저항 합에서 먼저 빼고, 그 뒤 최대치(75%). 저항 줄을 더 모아야 최대치에 닿음
    //   (전에는 최대치로 자른 뒤 헬만 −10 → 저항이 넘쳐서(나이트메어 추천 장비 합 111%, 헬 130~158%) 파밍할 이유가 없었음)
    zonePenalty: { normal: 0, nightmare: 0, hell: 0 },   // 정식 v2 (dc#140): 장비에 저항 줄이 없어져서 감소도 없앰 (예전 나이트메어 40 · 헬 70)
  };
  // 그 던전에서의 내 속성 저항: min(최대치, 장비 저항 합 − 던전 감소)
  const playerRes = (raw, cap, zone) => Math.min(cap, raw - (ELEMENTS.zonePenalty[zone] || 0));
  const pickElement = (rand) => ELEMENTS.list[Math.floor(rand() * ELEMENTS.list.length)];
  // 나이트메어·헬 몬스터 이름: 악몽의 (불꽃) 대악마 / 지옥의 (서리) 고블린 왕. base = 정예까지 붙은 원래 이름
  const zoneName = (zone, el, base) => tx("mon.zone", (z, p, b) => `${z} ${p ? p + " " : ""}${b}`,
    zone === "hell" ? tx("mon.hell", "지옥의") : tx("mon.nm", "악몽의"), el ? ELEMENTS.prefix[el] : "", base);
  const withElement = (m, el) => ({ ...m, name: zoneName(m.hell ? "hell" : "nm", el, m.base), ...(el ? { el } : {}) });

  const countOf = (M, n) => Math.min(M.max, Math.floor(M.start + M.perFloor * (Math.max(1, n) - 1)));
  const nmMonsterCount = (n) => countOf(NIGHTMARE.monsters, n);
  const hellMonsterCount = (n) => countOf(HELL.monsters, n);   // 헬·구멍 (dc#168: 나이트메어만 늘리고 헬은 예전 그대로)
  const nmScale = (n) => { const k = Math.max(1, n) - 1; return 1 + NIGHTMARE.perFloor * k + (NIGHTMARE.perFloor2 || 0) * k * k; };
  const nmAtkScale = (n) => { const k = Math.max(1, n) - 1; return 1 + NIGHTMARE.perFloor * k + NIGHTMARE.atkPerFloor2 * k * k; };
  // 75층에 나오는 몬스터 + 그 뒤에 나오는 몬스터(대악마·타이탄·공허의 군주·고룡). 뒤쪽일수록 자주
  const nightmarePool = () => MONSTERS.filter(m => (m.until ?? Infinity) >= NIGHTMARE.base);
  function pickNightmareType(rand) {
    const list = nightmarePool(), total = 2 ** list.length - 1;
    let r = rand() * total;
    for (let i = 0; i < list.length; i++) if ((r -= 2 ** i) < 0) return list[i];
    return list[list.length - 1];
  }
  // el: 속성 ("fire" | "ice" | "bolt", 없으면 속성 없음)
  const makeNightmare = (t, kind, n, el = null) => v2mul(nmRaw(t, kind, n, el), V2.nightmare);
  const makeNightmareBoss = (n, el = null) => v2mul(nmBossRaw(n, el), V2.nightmare);
  // 깊은 던전 경험치 (dc#170): 예전에는 나이트메어 1층부터 헬 50층까지 몬스터 경험치가 거의 그대로라 헬에서 레벨이 멈췄음 (Lv 39 → 40에 약 100층)
  //   나이트메어 n층 × (1 + nm × (n − 1)), 헬은 나이트메어 50층 값에 × (1 + hell × (n − 1)). 숫자는 시뮬레이션 (tools/sim-v2.mjs 끝 레벨)
  const DEEP_XP = { nm: 0.06, hell: 0.08 };
  const nmXpMul = (n) => 1 + DEEP_XP.nm * (Math.max(1, n) - 1);
  const hellXpMul = (n) => 1 + DEEP_XP.hell * (Math.max(1, n) - 1);
  function nmRaw(t, kind, n, el = null) {
    const m = makeMonster(t, kind, NIGHTMARE.base), k = nmScale(n), e = entryMul(NIGHTMARE.entry, n);
    const hp = Math.round(m.hp * NIGHTMARE.hp * k * e);
    return withElement({ ...m, base: m.name, xp: Math.round(m.xp * nmXpMul(n)), hp, maxHp: hp, atk: Math.round(m.atk * NIGHTMARE.atk * nmAtkScale(n) * e), def: Math.round(m.def * NIGHTMARE.def * nmAtkScale(n) * e), nm: 1 }, el);
  }
  function nmBossRaw(n, el = null) {
    const b = makeBoss(NIGHTMARE.base), k = nmScale(n), e = entryMul(NIGHTMARE.entry, n);
    const hp = Math.round(b.hp * NIGHTMARE.bossHp * k * e);
    return withElement({ ...b, base: b.name, xp: Math.round(b.xp * nmXpMul(n)), hp, maxHp: hp, atk: Math.round(b.atk * NIGHTMARE.bossAtk * nmAtkScale(n) * e), def: Math.round(b.def * NIGHTMARE.def * nmAtkScale(n) * e), nm: 1 }, el);
  }

  // ---- 헬 던전: 나이트메어를 완료한 사람이 들어가는 50층 던전 (완료하면 끝이 없는 구멍) ----
  // 몬스터 = 나이트메어 startNm층 몬스터 × 배율 × 층 배율 (나이트메어와 같은 모양의 곡선). 아이템 레벨 = 125 + 헬 층 (126~175, "지옥의" 아이템)
  // 모든 몬스터가 속성과 속성 저항을 가짐: 자기 속성 own%, 다른 속성은 층에 따라 otherFrom% → otherTo%, 보스는 +boss%
  // 헬에서는 플레이어의 속성 저항도 ELEMENTS.zonePenalty.hell%p 낮아짐 (장비 저항 합에서 먼저). 10·20·30·40·50층 보스는 네임드 (아래 NAMED)
  const HELL = {
    floors: 50, itemBase: NIGHTMARE.itemBase + NIGHTMARE.floors, startNm: NIGHTMARE.floors,
    // 층 배율: 나이트메어 곡선(50층 ×9.2) 그대로면 지옥의 장비가 따라가지 못해 헬 25층에서 고대 +10도 몰려오는 몬스터에게 100% 쓰러짐
    //   → 완만하게. 처음(0.017 / 0.0003 / 0.00023, 50층 ×2.55)은 40층부터 가팔라서 줄 품질 90% 장비가 40층 48% → 50층 99%
    //   → 4단계: 앞을 조금 올리고 뒤를 낮춤 (50층 HP ×2.32·공격 ×2.15). 시뮬레이션 (그 층 추천 조합 +10, 몰려오는 20마리, 줄 품질 90 · 95 · 100%):
    //   30층 4 · 0 · 0%, 40층 25 · 6 · 0%, 50층 42 · 23 · 3% (유니크·룬워드로 넘는 벽)
    //   → 장신구 3단계(세 힘 빼고 장신구 3칸) 뒤 줄 품질 95%가 헬 50층 13% / 14%로 쉬워져서, 공격력 제곱 항만 0.00003 → 0.00005 (50층 공격 ×2.15 → ×2.20)
    //     예전 목표(95% 약 20% / 25%)로. 고대는 7% / 14% → 12% / 13%, 30층 이하는 거의 그대로
    perFloor: 0.022, perFloor2: 0.0001, atkPerFloor2: 0.00005,
    hp: 1.0, atk: 1.0, bossHp: 1.0, bossAtk: 1.0,
    // 입구: 1~until층 몬스터 HP·공격 × mul. 나이트메어 장비(악몽의 힘 ×3)로 들어오는 층이라, 그대로면 나이트메어 50층보다 어려웠음
    //   (줄 품질 95% 장비로 몰려오는 20마리 48% vs 나이트메어 50층 37%). 5층 보스부터 지옥의 장비(×5)가 나와서 그 뒤로는 그대로
    entry: { until: 15, from: 0.4 },   // 정식 v2 (dc#140): 예전 1~4층 × 0.9 → 1층 0.4에서 15층까지 천천히 (시뮬레이션 tools/sim-v2.mjs)
    monsters: { start: 20, perFloor: 0.75, max: 50, spread: 3 },   // 한 층 몬스터 수: 1층 20마리에서 4층마다 3마리씩 늘어 41층부터 50마리 (예전 나이트메어와 같음, dc#168)
    res: { own: 50, otherFrom: 10, otherTo: 40, boss: 10 },
    gold: { kill: 5, pile: 12, floor: 0.75 },
    milestones: [10, 20, 30, 40, 50],   // 완료하면 로비 오른쪽 문으로 골라서 들어갈 수 있는 층
    clearStage: 51,
    presence: 3000,     // 로비 접속자 목록: 3000 + 헬 층 (골드 던전 2000번대와 구분)
  };
  const hellScale = (n) => { const k = Math.max(1, n) - 1; return 1 + HELL.perFloor * k + HELL.perFloor2 * k * k; };
  const hellAtkScale = (n) => { const k = Math.max(1, n) - 1; return 1 + HELL.perFloor * k + HELL.atkPerFloor2 * k * k; };
  // 헬 몬스터의 속성 저항 { fire, ice, bolt }
  function hellRes(n, el, boss = false) {
    const other = Math.round(HELL.res.otherFrom + (HELL.res.otherTo - HELL.res.otherFrom) * (Math.max(1, Math.min(HELL.floors, n)) - 1) / (HELL.floors - 1));
    const add = boss ? HELL.res.boss : 0;
    return Object.fromEntries(ELEMENTS.list.map(k => [k, (k === el ? HELL.res.own : other) + add]));
  }
  const toHell = (m, n, el, boss) => ({ ...m, name: zoneName("hell", m.el || null, m.base), nm: 0, hell: 1, res: hellRes(n, el, boss) });
  function makeHell(t, kind, n, el = pickElement(Math.random)) {
    const m = nmRaw(t, kind, HELL.startNm, el), e = entryMul(HELL.entry, n) * V2.hell.hp, ea = entryMul(HELL.entry, n) * V2.hell.atk;
    const hp = Math.round(m.hp * HELL.hp * hellScale(n) * e);
    return toHell({ ...m, xp: Math.round(m.xp * hellXpMul(n)), hp, maxHp: hp, atk: Math.round(m.atk * HELL.atk * hellAtkScale(n) * ea), def: Math.round(m.def * hellAtkScale(n) * entryMul(HELL.entry, n)) }, n, el, false);
  }
  function makeHellBoss(n, el = pickElement(Math.random)) {
    const b = nmBossRaw(HELL.startNm, el), e = entryMul(HELL.entry, n) * V2.hell.hp, ea = entryMul(HELL.entry, n) * V2.hell.atk;
    const hp = Math.round(b.hp * HELL.bossHp * hellScale(n) * e);
    return toHell({ ...b, xp: Math.round(b.xp * hellXpMul(n)), hp, maxHp: hp, atk: Math.round(b.atk * HELL.bossAtk * hellAtkScale(n) * ea), def: Math.round(b.def * hellAtkScale(n) * entryMul(HELL.entry, n)) }, n, el, true);
  }

  // ---- 헬 네임드 보스: 10·20·30·40·50층 보스 자리에 나옴 (헬 보스 × hpMul·atkMul, 보스 속성 저항) ----
  // atkMul은 시뮬레이션으로 하나씩 (그 층 추천 조합 +10, 1:1): 줄 품질 95% 장비로 10층 3% · 20층 11% · 30층 16% · 40층 15% · 50층 30%
  //   (고대면 1~7%, 90%면 22~57%). 처음(3단계)에는 고대 기준이라 줄 품질 90%가 49~97% 쓰러졌음
  // 쓰러뜨리면 룬 runes개 (RLItems.rollRunes). 패턴은 index.html 전투에서:
  //   shred  불가사리: 공격이 들어갈 때마다 내 방어력 −per% (최대 max%, 이 층을 떠나거나 쓰러뜨리면 풀림)
  //   clones 구미호: HP가 at 이하로 처음 내려가면 분신 count마리 (HP = 구미호 최대 HP × hp, 공격 × atk, 장비·골드 없음)
  //   sweep  이무기: every턴마다 보통 공격 대신 꼬리 휩쓸기 — radius칸 안이면 공격 × mul, 방패로 막을 수 없음
  //   reaper 저승사자: 한 번 보면 쓰러뜨릴 때까지 포탈 불가, 내 흡혈(스킬 흡혈 포함) × lifesteal
  //   judge  염라대왕: every턴마다 속성이 불 → 얼음 → 번개로 바뀜 (속성 저항도 따라 바뀜), HP enrageAt 이하면 공격 × enrageMul
  const NAMED_COLOR = "#ff4fd8";
  const NAMED = {
    runes: 2,
    bosses: {
      10: { id: "bulgasari", ch: "B", name: "불가사리", title: "쇠를 먹는 괴수", el: "fire", hpMul: 3, atkMul: 3.1, pattern: "shred", shred: { per: 5, max: 25 } },
      20: { id: "gumiho", ch: "F", name: "구미호", title: "아홉 꼬리 여우", el: "ice", hpMul: 3, atkMul: 1.9, pattern: "clones", clones: { at: 0.5, count: 2, hp: 0.15, atk: 0.6 } },
      30: { id: "imugi", ch: "S", name: "이무기", title: "용이 되지 못한 뱀", el: "bolt", hpMul: 3, atkMul: 2.15, pattern: "sweep", sweep: { every: 3, radius: 2, mul: 1.5 } },
      40: { id: "jeoseung", ch: "R", name: "저승사자", title: "명부의 사자", el: "ice", hpMul: 3, atkMul: 1.7, pattern: "reaper", reaper: { lifesteal: 0.5 } },
      50: { id: "yeomra", ch: "Y", name: "염라대왕", title: "저승의 왕", el: "fire", hpMul: 3, atkMul: 1.35, pattern: "judge", judge: { every: 3, enrageAt: 0.3, enrageMul: 2 } },
    },
  };
  const namedAt = (n) => NAMED.bosses[n] || null;
  function makeNamedBoss(n) {
    const N = namedAt(n);
    if (!N) return null;
    const b = makeHellBoss(n, N.el);
    const hp = Math.round(b.hp * N.hpMul);
    return {
      ...b, id: N.id, ch: N.ch, name: N.name, title: N.title, color: NAMED_COLOR, named: n, pattern: N.pattern, [N.pattern]: N[N.pattern],
      hp, maxHp: hp, atk: Math.round(b.atk * N.atkMul), xp: Math.round(b.xp * N.hpMul),
    };
  }
  // ---- 끝이 없는 구멍 (dc#124): 헬 50층을 완료한 사람의 마지막 도전. 마을 웨이포인트 맨 아래에서, 매번 1층부터 ----
  //   1~15층: 헬 50층 몬스터 + 네임드 보스 2마리가 계단을 지킴. 짝은 불가사리부터 차례로
  //     (불가사리·불가사리, 불가사리·구미호, 불가사리·이무기, 불가사리·저승사자, 불가사리·염라대왕, 구미호·구미호, 구미호·이무기 … 염라대왕·염라대왕)
  //   16~20층: 그 층의 몬스터가 모두 한 네임드 (16층 불가사리 … 20층 염라대왕). 20층을 깨면 끝 (다음 업데이트를 기다림)
  //   1층 = 헬 50층 세기, 한 층 내려갈 때마다 HP·공격력·방어력 +perFloor (선형, 20층 ×2.33)
  //   네임드는 모두 헬 50층 네임드(염라대왕) 세기: 헬 50층 보스 × named.hpMul·atkMul (패턴은 그 네임드 그대로)
  //   장비·골드·보석·룬은 떨어지지 않고, 경험치는 헬 50층의 xpMul배 × 층 배율
  const ABYSS = {
    floors: 20, perFloor: 0.07, xpMul: 150, hellFloor: 50,   // 경험치: 헬 50층의 150배 (dc#138: 3배 → 150배, 레벨 올리기용 던전)
    named: { hpMul: 3, atkMul: 1.35 },
    clearStage: 21,     // 랭킹: 20층 완료 = 21
    presence: 4000,     // 로비 접속자 목록: 4000 + 층 (헬 3000번대와 구분)
  };
  const NAMED_KEYS = Object.keys(NAMED.bosses).map(Number);   // 10 불가사리 · 20 구미호 · 30 이무기 · 40 저승사자 · 50 염라대왕
  const ABYSS_PAIRS = NAMED_KEYS.flatMap((a, i) => NAMED_KEYS.slice(i).map(b => [a, b]));   // 15쌍
  // n층의 구성: { pair: [네임드 키, 네임드 키] } (1~15층) | { all: 네임드 키 } (16~20층)
  function abyssPlan(n) {
    const k = Math.max(1, Math.min(ABYSS.floors, n));
    return k <= ABYSS_PAIRS.length ? { pair: ABYSS_PAIRS[k - 1] } : { all: NAMED_KEYS[k - ABYSS_PAIRS.length - 1] };
  }
  const abyssScale = (n) => 1 + ABYSS.perFloor * (Math.max(1, n) - 1);
  const abyssXp = (xp, n) => Math.round(xp / (hellXpMul(ABYSS.hellFloor) * nmXpMul(NIGHTMARE.floors)) * ABYSS.xpMul * abyssScale(n));   // dc#170: 헬 경험치가 층마다 늘어난 만큼 나눠서 구멍 경험치는 예전 그대로
  // 일반 몬스터: 헬 50층 몬스터 × 층 배율
  function makeAbyss(t, kind, n, el = pickElement(Math.random)) {
    const m = makeHell(t, kind, ABYSS.hellFloor, el), k = abyssScale(n);
    const hp = Math.round(m.hp * k);
    return { ...m, hp, maxHp: hp, atk: Math.round(m.atk * k), def: Math.round(m.def * k), xp: abyssXp(m.xp, n), abyss: 1 };
  }
  // 네임드 (key: 10·20·30·40·50 = 불가사리…염라대왕). guard: 계단을 지키는 2마리 (나머지는 계단을 막지 않음)
  // 16~20층의 일반 자리 네임드(guard = false, dc#125): 모습·패턴은 그 네임드, 세기·경험치는 그 층의 일반 몬스터
  //   (처음에는 지킴이와 같은 세기라 18층 이무기 약 50마리가 같은 턴에 꼬리를 휘둘러 들어가자마자 쓰러졌음)
  //   phase: 패턴 박자를 마리마다 다르게 (꼬리 휩쓸기가 한꺼번에 오지 않게)
  function makeAbyssNamed(key, n, guard = true, rand = Math.random) {
    const N = NAMED.bosses[key];
    if (!N) return null;
    if (!guard) {
      const m = makeAbyss(pickNightmareType(rand), "normal", n, N.el);
      return { ...m, id: N.id, ch: N.ch, name: N.name, title: N.title, color: NAMED_COLOR, kind: "elite", named: ABYSS.hellFloor, pattern: N.pattern, [N.pattern]: N[N.pattern],
        res: hellRes(ABYSS.hellFloor, N.el), mob: 1, phase: Math.floor(rand() * 6) };
    }
    const b = makeHellBoss(ABYSS.hellFloor, N.el), k = abyssScale(n);
    const hp = Math.round(b.hp * ABYSS.named.hpMul * k);
    return {
      ...b, id: N.id, ch: N.ch, name: N.name, title: N.title, color: NAMED_COLOR, named: ABYSS.hellFloor, pattern: N.pattern, [N.pattern]: N[N.pattern],
      hp, maxHp: hp, atk: Math.round(b.atk * ABYSS.named.atkMul * k), def: Math.round(b.def * k),
      xp: abyssXp(Math.round(b.xp * ABYSS.named.hpMul), n), abyss: 1,
    };
  }

  // 염라대왕: 지금 턴의 속성 (every턴마다 다음 속성)
  const judgeElement = (turn, every) => ELEMENTS.list[Math.floor(Math.max(0, turn) / every) % ELEMENTS.list.length];

  // rank: "normal" | "elite" | "king". kind는 모두 "golden" (드롭 등급표·서버 검증은 같음)
  function makeGolden(d, rank = "normal") {
    const R = GOLDEN.ranks[rank];
    const def = Math.max(0, ...pool(d).map(m => m.def)) + floorScale(d).def + GOLDEN.defAdd + R.defAdd;
    const toughest = Math.max(0, ...pool(d).map(m => m.hp)) * floorScale(d).hp;
    const hp = Math.round(Math.max(GOLDEN.hp(d), GOLDEN.hpOfPool * toughest) * R.hpMul);
    return {
      id: GOLDEN.id, ch: GOLDEN.ch, name: R.name, color: GOLDEN.color, kind: "golden", rank,
      hp, maxHp: hp, atk: 0, def, xp: Math.round(GOLDEN.xp(d) * R.xpMul),
      fleeTurns: R.fleeTurns, moves: R.moves, blink: R.blink, drops: R.drops, goldMul: R.goldMul,
    };
  }

  // 저장된 층의 몬스터 이름을 지금 언어로 다시 지음 (층을 만들 때의 언어로 남지 않게). 저장된 종류(id)·등급·던전·속성으로
  // 네임드 → 네임드 이름, 황금 고블린 → 등급 이름, 그 밖 → (정예) 원래 이름에 나이트메어·헬이면 "악몽의/지옥의 (속성)". 모르는 몬스터면 원래 이름
  function nameOf(e) {
    if (!e || typeof e !== "object") return e?.name;
    const N = Object.values(NAMED.bosses).find(b => b.id === e.id);
    if (N) return N.name;
    if (e.kind === "golden") return GOLDEN.ranks[e.rank]?.name ?? GOLDEN.name;
    const t = MONSTERS.find(m => m.id === e.id) || BOSSES.find(b => b.id === e.id);
    if (!t) return e.name;
    const base = e.kind === "elite" ? tx("mon.elite", (n) => `정예 ${n}`, t.name) : t.name;
    if (e.hell) return zoneName("hell", e.el || null, base);
    if (e.nm) return zoneName("nm", e.el || null, base);
    return base;
  }

  const api = {
    MONSTERS, FLOOR, floorScale, DEFENSE_K, damageToPlayer, ELITE, BOSSES, BOSS_EVERY, MAX_FLOOR, CLEAR_STAGE, EFF_MAX, effLevel, BOSS_SCALE,
    nameOf, entryMul, NORMAL, V2, SWARM, RANGED, rangedLiveShare, LIVE_HARD, liveHardMul, NORMAL_ELEM, normalElemShare, PETS, PET_GRADES, petSource, petDropChance, petKey, parsePetKey, petSprite, petName, rollPetGrade, petGrade, gradeRank, petMonsters, petGradesFor, petSrcOf, GIFT_PETS, giftPets, SMASH, smashPct, RESCUE, SHOTS, shotDeepMul, normalMul, makeNormal, makeNormalBoss, NIGHTMARE, GOLD_DUNGEON, ELEMENTS, playerRes, pickElement, nmScale, nmAtkScale, CROWD, crowdCut, nmMonsterCount, hellMonsterCount, DEEP_XP, nmXpMul, hellXpMul, nightmarePool, pickNightmareType, makeNightmare, makeNightmareBoss,
    HELL, hellScale, hellAtkScale, hellRes, makeHell, makeHellBoss, NAMED, NAMED_COLOR, namedAt, makeNamedBoss, judgeElement,
    ABYSS, ABYSS_PAIRS, abyssPlan, abyssScale, makeAbyss, makeAbyssNamed, BOSS_COLOR, GOLDEN, GOLD, STAIRS_BLOCK_RADIUS,
    pool, spawnRates, pickType, eliteChance, makeMonster, isBossFloor, makeBoss, makeGolden, goldenRank,
    goldMultiplier, rollGold,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RLMonsters = api;
})(typeof self !== "undefined" ? self : this);
