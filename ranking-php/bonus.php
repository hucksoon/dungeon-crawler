<?php
// 무료 선물 (dc#105 → dc#183 펫): BONUS_HOURS시간마다 광고를 보면 아직 없는 펫 3마리를 보여 주고, 그중 하나를 골라 받음. api.php가 불러서 씀.
//
//   GET  api.php?r=bonus_status                     지금 받을 수 있는지(ready), 다음 시각(nextAt), 아직 안 고른 선물(pending)
//   POST api.php?r=bonus_open  { adTicket, have }   광고 티켓(ads.php, kind bonus)으로 펫 3마리를 만듦. BONUS_HOURS시간마다 한 번
//                                                   have: 게스트가 이 기기에 가진 펫 이름표 (게스트 펫은 서버에 없어서 겹치지 않게). 로그인 사용자는 서버 목록도 뺌
//   POST api.php?r=bonus_pick  { id, pick }         3마리 중 하나 고르기 (한 번만). 로그인 사용자는 펫 목록(pets)에 바로 넣고 목록을 돌려줌,
//                                                   게스트는 고른 펫만 돌려줌 (그 기기에 두었다가 로그인하면 pet_claim으로 올림). 로그인 사용자는 BONUS_CASH_CHANCE 확률로 캐시 1~3개가 우편함으로
//
// 펫을 모두 모은 로그인 사용자 (dc#184): 펫 대신 캐시 BONUS_DONE_CASH(1~3개) 카드 하나 ({cash: n}), 고르면 우편함으로 (10% 보너스는 따로 없음)
//   모두 모았는지는 서버 펫 목록만 봄 (게임이 보낸 have로 캐시를 받을 수 없게). 게스트·포털은 캐시가 없어서 그대로 배너 없음(pets_complete)
//
// 펫 고르기 규칙은 monsters.js giftPets와 같음: 한 칸은 보스·네임드, 두 칸은 보통 몬스터, 등급은 그 몬스터를 쓰러뜨렸을 때의 등급표
//   펫마다 떨어뜨린 종류(src)를 같이 기록해서 pet_claim의 확인(나올 수 있는 등급)과 맞음
// 정식 v2 전(dc#105~)에는 세트·유니크 장비 3개였음. 새 판마다 장비를 비우게 되면서(dc#165) 펫으로 바꿈 (dc#183)
//   예전에 고른 장비의 시드는 bonus_items에 남아 있어 그대로 인정 (seed_origin_ok). 아직 안 고른 예전 장비 선물은 펫 선물로 바꿔 줌
// 개발자 계정(운영자 기기)은 시간 제한 없이 시험할 수 있음 (광고는 그대로 봐야 함)

const BONUS_HOURS = 3;
const BONUS_CASH_CHANCE = 0.1;
const BONUS_CASH = [1, 3];
const BONUS_PETS = 3, BONUS_PETS_BIG = 1;   // 펫 3마리 중 보스·네임드 칸 (monsters.js GIFT_PETS)
const BONUS_DONE_CASH = [1, 3];             // 펫을 모두 모은 뒤의 선물 (로그인 사용자, dc#184)
const R_BONUS_SEED = '/^bonus\|([0-9a-f]{16})\|([enj])(\d{1,2})\|(s[0-2]_\d{1,4}|[ua]\d{1,4})$/';   // 예전 장비 선물의 시드

function bonus_tables(PDO $pdo): void {
    $pdo->exec('CREATE TABLE IF NOT EXISTS bonus_offers (
        id          VARCHAR(32) PRIMARY KEY,
        pkey        VARCHAR(64) NOT NULL,
        tier        VARCHAR(12) NOT NULL,
        offers      TEXT NOT NULL,
        picked      INTEGER,
        cash        INTEGER NOT NULL DEFAULT 0,
        created_at  BIGINT NOT NULL,
        picked_at   BIGINT
    )');
    try { $pdo->exec('CREATE INDEX idx_bonus_offers_owner ON bonus_offers (pkey, created_at)'); } catch (PDOException $e) { /* 이미 있음 */ }
    // 고른 선물의 시드 (seed_origin_ok가 이것만 인정)
    $pdo->exec('CREATE TABLE IF NOT EXISTS bonus_items (
        seed        VARCHAR(80) PRIMARY KEY,
        offer_id    VARCHAR(32) NOT NULL,
        pkey        VARCHAR(64) NOT NULL,
        src         VARCHAR(12) NOT NULL,
        lvl         INTEGER NOT NULL,
        rev         INTEGER NOT NULL,
        created_at  BIGINT NOT NULL
    )');
}

function bonus_seed_ok(string $seed, string $src, int $lvl, int $rev): bool {
    return (int)q_val('SELECT COUNT(*) FROM bonus_items WHERE seed = ? AND src = ? AND lvl = ? AND rev = ?', [$seed, $src, $lvl, $rev]) > 0;
}

// 아직 없는 펫 중 3마리 (monsters.js giftPets와 같은 규칙). 모두 모았으면 빈 목록
function bonus_pets(array $have): array {
    $own = array_flip($have);
    $big = []; $small = [];
    foreach (PET_MONSTERS as $id) { if (isset($own[$id])) continue; if (pet_src_of($id) === 'elite') $small[] = $id; else $big[] = $id; }
    $out = [];
    for ($k = 0; $k < BONUS_PETS; $k++) {
        $wantBig = $k < BONUS_PETS_BIG;
        if ($wantBig ? !$big : !$small) $wantBig = !$wantBig;
        if ($wantBig ? !$big : !$small) break;
        if ($wantBig) { $i = random_int(0, count($big) - 1); $id = $big[$i]; array_splice($big, $i, 1); }
        else { $i = random_int(0, count($small) - 1); $id = $small[$i]; array_splice($small, $i, 1); }
        $src = pet_src_of($id);
        $out[] = ['key' => $id, 'g' => pet_roll_grade($src), 'src' => $src];
    }
    return $out;
}
// 겹치지 않게 뺄 펫: 로그인 사용자는 서버 목록, 그리고 게임이 알려 준 이 기기의 펫 (이상한 이름표는 버림)
function bonus_have(array $who, $sent): array {
    $have = [];
    if (is_array($sent)) foreach (array_slice($sent, 0, 200) as $k) if (pet_parse($k)) $have[] = $k;
    if ($who['kind'] === 'user') foreach (array_keys((array)pets_of($who['key'])['have']) as $k) $have[] = $k;
    return array_values(array_unique($have));
}

// 선물 내용: 아직 없는 펫 3마리. 로그인 사용자가 서버 목록으로 펫을 모두 모았으면 캐시 카드 하나 (dc#184)
//   게임이 보낸 have까지 빼서 비었어도 서버 목록에 아직 없는 펫이 있으면 그 펫을 줌
function bonus_offers_for(array $who, $sent): array {
    $pets = bonus_pets(bonus_have($who, $sent));
    if ($pets || $who['kind'] !== 'user') return $pets;
    $pets = bonus_pets(bonus_have($who, null));
    return $pets ?: [['cash' => random_int(BONUS_DONE_CASH[0], BONUS_DONE_CASH[1])]];
}
function bonus_tier(array $offers): string { return isset($offers[0]['cash']) ? 'cash' : 'pet'; }

function bonus_last(string $key): ?array {
    $r = q_row('SELECT * FROM bonus_offers WHERE pkey = ? ORDER BY created_at DESC LIMIT 1', [$key]);
    return $r ?: null;
}
function bonus_out(array $o): array {
    return ['id' => $o['id'], 'offers' => json_decode($o['offers'], true), 'createdAt' => (int)$o['created_at']];
}

function bonus_status_for(array $who): array {
    $last = bonus_last($who['key']);
    $now = now_ms();
    $next = $last ? (int)$last['created_at'] + BONUS_HOURS * 3600000 : 0;
    $pending = $last && $last['picked'] === null ? bonus_out($last) : null;
    // 아직 안 고른 예전 장비 선물 (dc#183 전에 광고를 봄) → 같은 선물 번호로 펫 선물로 바꿔 줌 (광고를 다시 보지 않아도 됨)
    //   로그인 사용자가 선물을 연 뒤 던전에서 그 펫들을 모두 얻었어도 새로 만들어 줌 (고를 것이 없어 막히지 않게)
    $owned = function () use ($who, $pending) {
        if ($who['kind'] !== 'user') return false;
        $have = (array)pets_of($who['key'])['have'];
        foreach ($pending['offers'] as $p) if (!isset($p['key']) || !isset($have[$p['key']])) return false;
        return true;
    };
    if ($pending && (isset($pending['offers'][0]['seed']) || $owned())) {
        $pets = bonus_offers_for($who, null);
        db()->prepare('UPDATE bonus_offers SET tier = ?, offers = ? WHERE id = ? AND picked IS NULL')->execute([bonus_tier($pets), json_encode($pets), $pending['id']]);
        $pending['offers'] = $pets;
    }
    return [
        'hours' => BONUS_HOURS, 'ready' => !$pending && ($now >= $next || !empty($who['unlimited'])), 'nextAt' => $pending ? null : max($now, $next),
        'pending' => $pending,
        // 캐시는 Xsolla 계정에 들어가서 로그인 사용자만
        'cash' => $who['kind'] === 'user' ? ['chance' => BONUS_CASH_CHANCE, 'min' => BONUS_CASH[0], 'max' => BONUS_CASH[1], 'done' => BONUS_DONE_CASH] : null,
    ];
}
function bonus_status(): array { return bonus_status_for(identify()); }

function bonus_open(): array {
    $who = identify();
    $body = read_body(8192);
    $st = bonus_status_for($who);
    if ($st['pending']) return array_merge($st, ['ok' => true]);   // 아직 안 고른 선물이 있으면 그대로 (광고 티켓은 쓰지 않음)
    if (!$st['ready']) throw new HttpError(429, 'bonus_wait');
    $t = check_ticket($who, $body['adTicket'] ?? null, 'bonus');
    $pets = bonus_offers_for($who, $body['have'] ?? null);
    if (!$pets) throw new HttpError(409, 'pets_complete');   // 게스트가 펫을 모두 모음 (게임은 이때 배너를 보여 주지 않음)
    $id = new_id();
    $now = now_ms();
    tx(function (PDO $pdo) use ($who, $t, $id, $pets, $now) {
        use_ticket($t['id']);
        // 같은 시간 안에 두 번 열지 못하게 (동시에 요청해도 하나만)
        if (empty($who['unlimited'])) {
            $recent = (int)q_val('SELECT COUNT(*) FROM bonus_offers WHERE pkey = ? AND created_at > ?', [$who['key'], $now - BONUS_HOURS * 3600000]);
            if ($recent > 0) throw new HttpError(429, 'bonus_wait');
        }
        $pdo->prepare('INSERT INTO bonus_offers (id, pkey, tier, offers, created_at) VALUES (?, ?, ?, ?, ?)')
            ->execute([$id, $who['key'], bonus_tier($pets), json_encode($pets), $now]);
    });
    return array_merge(bonus_status_for($who), ['ok' => true]);
}

function bonus_pick(): array {
    $who = identify();
    $body = read_body(256);
    $o = q_row('SELECT * FROM bonus_offers WHERE id = ? AND pkey = ?', [(string)($body['id'] ?? ''), $who['key']]);
    if (!$o || $o['picked'] !== null) throw new HttpError(404, 'not_found');
    $pick = $body['pick'] ?? null;
    $pets = json_decode($o['offers'], true);
    $user = $who['kind'] === 'user';
    if (!is_int($pick) || !isset($pets[$pick])) throw new HttpError(400, 'bad_pick');
    if (isset($pets[$pick]['cash'])) return bonus_pick_cash($who, $o, $pick, (int)$pets[$pick]['cash']);
    if (!isset($pets[$pick]['key'])) throw new HttpError(400, 'bad_pick');
    $pet = $pets[$pick];
    // 선물을 연 뒤 던전에서 같은 펫을 얻었으면 다른 펫을 골라 달라고 함 (선물은 그대로)
    if ($user && q_val('SELECT 1 FROM pets WHERE pkey = ? AND pet_key = ?', [$who['key'], $pet['key']])) throw new HttpError(409, 'have');
    $cash = $user && random_int(0, 999) < BONUS_CASH_CHANCE * 1000 ? random_int(BONUS_CASH[0], BONUS_CASH[1]) : 0;
    $now = now_ms();
    tx(function (PDO $pdo) use ($who, $o, $pick, $pet, $cash, $now, $user) {
        $up = $pdo->prepare('UPDATE bonus_offers SET picked = ?, picked_at = ?, cash = ? WHERE id = ? AND picked IS NULL');
        $up->execute([$pick, $now, $cash, $o['id']]);
        if ($up->rowCount() !== 1) throw new HttpError(404, 'not_found');
        // 로그인 사용자: 펫 목록에 바로 (하루 한도는 던전에서 얻는 펫에만)
        if ($user) $pdo->prepare('INSERT INTO pets (pkey, pet_key, grade, src, day, got_at) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$who['key'], $pet['key'], $pet['g'], $pet['src'], today_kst(), $now]);
        if ($cash > 0) add_mail($who['key'], 'gift', ['cash' => $cash, 'note' => '무료 선물 보너스 캐시',
            'notes' => ['en' => 'Free gift bonus cash', 'ja' => '無料ギフトのボーナスキャッシュ']], $now);
    });
    return array_merge(bonus_status_for($who), ['ok' => true, 'pet' => $pet, 'cash' => $cash, 'mail' => $user ? mail_count($who['key']) : 0],
        $user ? ['pets' => pets_of($who['key'])] : []);
}

// 펫을 모두 모은 뒤의 캐시 선물 고르기 (dc#184): 우편함으로. 로그인 사용자에게만 만들어짐
function bonus_pick_cash(array $who, array $o, int $pick, int $cash): array {
    if ($who['kind'] !== 'user' || $cash < BONUS_DONE_CASH[0] || $cash > BONUS_DONE_CASH[1]) throw new HttpError(400, 'bad_pick');
    $now = now_ms();
    tx(function (PDO $pdo) use ($who, $o, $pick, $cash, $now) {
        $up = $pdo->prepare('UPDATE bonus_offers SET picked = ?, picked_at = ?, cash = ? WHERE id = ? AND picked IS NULL');
        $up->execute([$pick, $now, $cash, $o['id']]);
        if ($up->rowCount() !== 1) throw new HttpError(404, 'not_found');
        add_mail($who['key'], 'gift', ['cash' => $cash, 'note' => '무료 선물 캐시 (펫을 모두 모음)',
            'notes' => ['en' => 'Free gift cash (all pets collected)', 'ja' => '無料ギフトのキャッシュ（ペットをすべて集めた）']], $now);
    });
    return array_merge(bonus_status_for($who), ['ok' => true, 'pet' => null, 'cash' => $cash, 'mail' => mail_count($who['key']), 'pets' => pets_of($who['key'])]);
}
