# 랭킹 서버 (PHP 버전)

`ranking/worker.js`(Cloudflare Workers)와 **같은 API와 규칙**을 PHP로 만든 버전이에요. 이미 운영 중인 PHP 서버에 폴더째 올려서 써요.
랭킹 기준, 개인정보 원칙(원본 이메일 저장 안 함, HMAC, 개발자 계정 제외)은 [Cloudflare 버전 문서](../ranking/README.md)와 같아요.

## 필요한 것

- PHP 7.4 이상, 확장: `pdo_sqlite`(또는 `pdo_mysql`), `openssl`, `curl`, `mbstring`
- HTTPS로 공개된 주소 (게임이 https라서 http 주소는 브라우저가 막아요)

## 올리기

1. 이 폴더(`api.php`, `.htaccess`, `data/`)를 서버에 올려요. 예: `https://내서버/ranking/`
2. `config.sample.php`를 `config.php`로 복사하고 값을 채워요
   - `hash_key`: `php -r "echo bin2hex(random_bytes(32));"` 로 만든 값. **따로 안전하게 보관**하세요 (잃어버리면 같은 사람을 다시 찾을 수 없어요)
   - `dev_emails`: 랭킹에서 뺄 개발자 이메일, 쉼표로 구분
   - `jwt_secret`: 비워 두면 돼요 (Xsolla 공개 키 또는 Xsolla 확인 API로 검증)
3. `data/` 폴더를 웹 서버가 쓸 수 있게 해요 (예: `chmod 770 data`, 소유자를 웹 서버 계정으로). SQLite DB와 키 캐시가 여기에 생겨요
4. 브라우저로 `https://내서버/ranking/api.php?r=ranking` 을 열어 `{"type":"stage","total":0,...}` 이 나오면 성공
5. 게임 저장소의 `ranking-config.js`에 주소를 넣어요: `window.RANKING_API = "https://내서버/ranking/api.php";`

### 보안

- `config.php`와 `data/`는 비밀값과 DB예요. Apache면 함께 들어 있는 `.htaccess`가 막아 줘요
- **nginx**면 `.htaccess`가 동작하지 않아요. 아래처럼 막거나, `config.php`와 DB를 웹 루트 밖으로 옮기고 웹 서버 환경변수 `RANKING_CONFIG`에 config 경로를 지정하세요

```nginx
location ~ ^/ranking/(config\.php|config\.sample\.php|README\.md|data/) { deny all; }
```

- 가장 안전한 배치: `config.php`와 `data/`를 웹 루트 밖(예: `/var/app/ranking/`)에 두고 `api.php`만 공개

## API

| 요청 | 설명 |
| --- | --- |
| `POST api.php?r=score` `{ stage, item }` | 내 기록 올리기. 더 좋은 기록만 반영 |
| `GET api.php?r=ranking&type=stage\|item&limit=50` | 랭킹 (최대 100명) |
| `GET api.php?r=me` | 내 순위 |
| `GET api.php?r=player&id=<공개 ID>` | 그 사람이 최고 층을 세운 순간의 장비·능력치, 최강 아이템 |
| `POST api.php?r=lobby` `{ scene: "lobby", x, y, portal, skins? }` 또는 `{ scene: "dungeon", depth }` | 로비 위치(또는 탐험 중인 층)를 알리고, 지금 접속 중인 사람들을 받음. `skins`: 쓰고 있는 이벤트 스킨 → 그 계정이 가진 것만 남겨서 다른 사람 목록에 `skins`로 (dc#137) |
| `GET api.php?r=market&slot=&rarity=&sort=new\|cash\|gold` | 거래소에 올라온 아이템 (누구나) |
| `POST api.php?r=market_list` `{ item, gold, cash, stage }` | 아이템 올리기 (로그인) |
| `POST api.php?r=market_cancel` `{ id }` | 내 아이템 내리기 → 우편함 |
| `POST api.php?r=market_buy` `{ id }` | 사기: 캐시(가격 + 수수료 1)를 Xsolla에서 차감 |
| `GET api.php?r=market_mine` | 내가 올린 아이템, 지난 거래, 우편함 |
| `POST api.php?r=mail_claim` `{ id }` | 우편 받기 (판매 캐시는 이때 Xsolla로 지급) |
| `POST api.php?r=mail_claim` `{ id, pick }` | 고대 유니크 선택 상자 열기: 고른 유니크(`pick` = 유니크 키)를 고대로 |
| `POST api.php?r=ubox_collect` | 현금으로 산 고대 유니크 선택 상자를 Xsolla 인벤토리에서 꺼내 우편함으로 (상점이 결제 직후 부름. `market_mine`도 같은 일을 함) |
| `GET api.php?r=entry_status` | 오늘 무료 입장·광고 보상이 몇 번 남았는지 |
| `POST api.php?r=entry` `{ adTicket? }` | 1층 문으로 새로 시작 (하루 무료 5회, 그 뒤엔 광고 티켓) |
| `POST api.php?r=ad_start` `{ kind }` | 광고 보기 전에 티켓 받기 (entry / revive / fee / bonus) |
| `POST api.php?r=revive_ad` `{ adTicket }` | 광고 보고 부활 |
| `GET api.php?r=bonus_status` | 무료 선물(dc#105 → dc#183 펫, `bonus.php`): 지금 받을 수 있는지, 다음 시각, 아직 안 고른 선물 |
| `POST api.php?r=bonus_open` `{ adTicket, have }` | 광고를 보고 아직 없는 펫 3마리 만들기 (3시간마다). 한 칸은 보스·네임드, 두 칸은 보통 몬스터, 등급은 그 몬스터의 펫 등급표. `have`는 게스트가 기기에 가진 펫 (겹치지 않게). 서버 펫 목록으로 모두 모은 로그인 사용자는 캐시 카드 하나 `{ cash: 1~3 }` (dc#184), 게스트가 모두 모았으면 409 `pets_complete` |
| `POST api.php?r=bonus_pick` `{ id, pick }` | 3마리 중 하나 고르기 (한 번만). 로그인 사용자는 계정 펫 목록(`pets`)에 바로 넣고 목록을 돌려줌, 게스트는 펫만 (기기에 두었다가 로그인하면 `pet_claim`). 그사이 던전에서 얻은 펫이면 409 `have`. 로그인 사용자는 10% 확률로 캐시 1~3개가 우편함으로. 캐시 카드를 고르면 그 캐시가 우편함으로 (`pet: null`, 10% 보너스는 없음) |
| `GET api.php?r=event_status` | 이벤트(dc#130, `event.php`): 지금 이벤트, 오늘 받았는지, 가진 재화·스킨 (게스트는 이벤트 정보만) |
| `POST api.php?r=event_claim` | 오늘의 무료 이벤트 재화 받기 (dc#131): 상점이 Xsolla 무료 아이템 `event_coin`(1인당 하루 1개, 매일 한국 시간 오전 10시 초기화)을 주문하면, 서버가 사용자 인벤토리에서 꺼내(소모) 재화로 (기념일은 2개). 이벤트 기간에만 (로그인) |
| `POST api.php?r=event_skin` `{ skin }` | 재화 6개 → 스킨 (계정에 영구, 한 번만). 이벤트 끝나고 7일까지 (로그인) |
| `POST api.php?r=event_cash` `{ amount }` | 남은 재화 → 캐시 1:1, 우편함으로. 이벤트 끝나고 7일까지 (로그인). 그 뒤에 남은 재화는 다음 접속(이벤트 상태·로비·우편함) 때 자동으로 캐시 우편 |
| `GET api.php?r=profile` | 내 계정 저장 (가방·진행 상황) (로그인) |
| `POST api.php?r=profile` `{ rev, data }` | 계정 저장 올리기. 저장 번호가 다르면 서버 내용을 돌려줌 |
| `GET api.php?r=geo` | 접속한 IP의 나라 코드 `{ country: "KR" }` (모르면 `null`). 게임 언어 자동 설정용, IP는 저장하지 않음 |

## 언어 (서버 문구)

서버가 만드는 문구(아이템 이름·능력치 줄·세트 효과·우편 메모·게스트 이름)는 한국어 그대로 저장하고, 화면이 그 언어로 다시 써요:

- 아이템 화면 정보에 `ref`(아이템 참조: 시드·출처·레벨·버전·강화·id·고대 굴림·옵션 재련·홈), 능력치 줄마다 `k`·`v`(능력치 키와 값), `setId`, 세트에 `id`를 같이 줌 → 게임·랭킹 화면이 아이템을 다시 만들어 그 언어의 이름과 줄로
- 예전 기록(이 필드가 생기기 전)은 `r=player`가 보여줄 때 한국어 줄에서 `k`·`v`와 세트 id를 채우고, 아이템 이름은 화면이 한국어 이름을 조각(고대·강화·지옥의/악몽의·속성·등급·종류·세트·유니크·룬워드)으로 나눠 그 언어로 다시 조립 (`RLItems.nameFromKo`)
- 우편 메모("24시간이 지나 돌아온 아이템" 등)와 "게스트 #…"는 화면이 알아보고 바꿈. 운영자가 `gift.php`로 쓴 메모는 `--en`·`--ja`로 그 언어 메모를 같이 주면 그 언어로(우편 `notes`), 없으면 쓴 그대로

## 게임 언어 자동 설정 (나라 찾기)

게임은 **직접 고른 언어 → 접속한 IP의 나라 → 브라우저 언어** 순으로 언어를 정해요 (한국 한국어 · 일본 일본어 · 나머지 영어). 나라는 `r=geo`가 아래 순서로 찾아요:

1. CDN 헤더 `CF-IPCountry` (Cloudflare를 거칠 때)
2. 웹 서버 GeoIP 모듈 환경변수 (`GEOIP_COUNTRY_CODE` · `MM_COUNTRY_CODE` · `GEOIP2_COUNTRY_CODE`)
3. PHP `geoip` 확장 (`geoip_country_code_by_name`)
4. **나라 DB** (`.mmdb`): `config.php`의 `geo_mmdb`, 비워 두면 `cache_dir`의 `geo-country.mmdb`. 읽기 코드는 `vendor/maxmind-db` (MaxMind DB Reader v1.13.1, Apache-2.0)라 서버에 따로 설치할 것 없음

아무것도 없으면 `null`이고 게임은 브라우저 언어를 써요. IP는 저장하지 않아요.

### 나라 DB 받기 (DB-IP IP to Country Lite, 무료 · CC BY 4.0)

```sh
cd /var/www/html/ranking
sudo -u www-data sh geo-update.sh        # 이번 달(없으면 지난달) DB를 받아 확인(8.8.8.8 → US)한 뒤 바꿔 넣음
sudo -u www-data php admin.php geo 8.8.8.8   # 확인: DB 종류·만든 날짜·나라
```

매달 새 DB가 나와요. cron (매달 3일 04:17): `17 4 3 * * cd /var/www/html/ranking && sh geo-update.sh >/dev/null` (www-data의 crontab에)

출처 표기("IP Geolocation by DB-IP")는 `privacy.html`에 있어요.

## 로비 (지금 접속 중인 사람)

- 게임은 로비에서 1초마다, 던전에서는 10초마다 `lobby`를 불러요. 소식이 끊기면 로비는 8초, 던전은 25초 뒤 목록에서 빠져요
- `presence` 표에는 내부 키(HMAC), 공개 ID, 가린 이름, 위치만 있어요. 1분 넘게 소식이 없는 줄은 지워요
- 개발자 계정(`dev_emails`)은 다른 사람에게 이메일(가린 것도) 대신 **"운영자"**로 보이고, 로비 이름 앞에 하늘색 GM 표시가 붙어요 (`staff: true`). 거래소 판매자 이름 등 새로 기록되는 이름도 "운영자". 랭킹에서는 빠져요
- 층 랭킹 1~3위는 `lobby` 응답의 사람마다 `crown: 1|2|3`이 붙고, 게임이 이름 왼쪽에 금·은·동 왕관을 그려요. 요청마다 랭킹에서 다시 계산해서, 밀려나면 바로 사라져요
- 접속자가 많아지면(수십 명 이상) SQLite 대신 MySQL을 쓰거나, 웹소켓 서버로 바꾸는 걸 생각해 보세요

## 장비 보기와 위조 검증 (PHP 버전에만 있음)

- 게임은 장착 장비와 최강 아이템의 **(시드, 출처, 아이템 레벨, 규칙 버전, 강화 단계)** 만 보내요
- 서버는 `rules.php`(items.js와 같은 규칙)로 아이템을 **다시 만들어** 등급·능력치·이름을 직접 계산해요. 게임이 보낸 능력치나 이름은 쓰지 않아요
- 시드가 게임이 실제로 쓰는 형식인지 확인해요: 몬스터 처치·포션 자리(그 층, 드롭 확률 안), 상점(보스 층 바로 전 층, 예전 기록은 보스 층도), 장비 상자. 층과 아이템 레벨이 맞아야 하고 최고 층보다 높을 수 없어요
- 통과하지 못한 장비는 빼고 저장해요 (장비 창에 "확인되지 않은 장비 N개"로 표시). 최강 아이템이 통과하지 못하면 아이템 랭킹에 반영하지 않아요
- 장비는 **최고 층을 새로 세운 순간**의 것을 저장해요. 기능이 생기기 전 기록은 같은 층에 다시 도달하면 채워져요
- 한계: 시드 규칙이 공개돼 있어서, 좋은 아이템이 나오는 시드를 오프라인에서 찾아 보내는 것까지는 막지 못해요 (실제 획득 기록을 서버가 받아야 막을 수 있어요). 강화 단계와 최고 층도 게임이 보내는 값이에요
- `items.js`의 규칙을 바꾸면 `rules.php`도 같이 바꿔야 해요 (다르면 정상 아이템이 거부돼요)

## 거래소와 우편함

- 로비의 거래소에서 가방의 아이템을 골드·캐시 가격으로 올리고, 다른 사람이 사요. 거래는 **로그인 사용자만** (캐시 수수료 때문)
- **수수료**: 모든 거래에 캐시 1. 사는 사람이 가격에 더해 내요 (가격 ◆3 → ◆4 차감). 판매자는 정한 가격을 그대로 받아요
- **레전더리·세트** 아이템은 캐시 가격이 1 이상이어야 해요
- 캐시 차감: 서버가 **구매자의 로그인 토큰**으로 Xsolla 인벤토리의 가상 화폐를 사용(consume)해요. 별도 아이템이 필요 없어요
- 판매 대금: 판매자 **우편함**으로 가요. 받을 때 서버가 **프로젝트 API 키**로 Xsolla에 캐시를 지급(reward)해요 → `config.php`에 `xsolla_api_key`가 있어야 해요
- 산 아이템, 내린 아이템, **24시간이 지나 안 팔린 아이템**도 우편함으로 가요. 가방(48칸)이 가득 차면 정리한 뒤 받아요
- 한 사람이 동시에 올릴 수 있는 건 10개
- 서버에 남는 것: 아이템(시드로 다시 만든 정보), 판매자·구매자(내부 키와 가린 이름), 골드·캐시 가격, 수수료, 올린·팔린·끝난 시간 (`listings` 표), 우편(`mail` 표), 아이템 ID별 주인(`item_owner` 표). Xsolla 사용자 ID·이메일·토큰은 저장하지 않아요
- 복사 방지: 아이템 ID는 시드에서 정해져서 복사본도 ID가 같아요. 남에게 넘어간 아이템은 원래 주인이 다시 올릴 수 없고, 랭킹에서도 인정하지 않아요
- 한계: 골드는 게임(브라우저)에 저장되는 값이라 서버가 잔액을 확인할 수 없어요. 캐시는 Xsolla가 확인해요

### 설정 (`config.php`에 추가)

```php
    'xsolla_api_key' => '<프로젝트 API 키>',   // Publisher Account → 프로젝트 설정 → API 키. 판매 대금 지급에 필요
    // 'xsolla_project_id' => 317991,           // 기본값. 다른 Store 프로젝트를 쓸 때만
```

## 한정 판매: 고대 유니크 선택 상자 (현금, 계정당 1회)

- 상점(`shop.html`)의 **🎁 한정 판매**에서 **현금**($4.99 · ₩6,900 · ¥750)으로 사요. Xsolla 카탈로그의 `ancient_unique_box` (그룹 `limited_offers`, 구매 제한 계정당 1회 — `tools/xsolla-catalog.mjs`가 만듦). 다 사면 Xsolla가 그 사람의 상점 목록에서 빼요
- 결제가 끝나면 Xsolla가 그 사람 **인벤토리**에 상자를 넣어요 → 서버가 **그 사람의 로그인 토큰**으로 상자를 꺼내(consume) **우편함**에 넣어요 (`mail` 표, kind `ubox`). 꺼내기에 성공한 만큼만 우편이 생겨서 두 번 들어가지 않아요
- 로비 우편함에서 **열기** → 유니크 15종 중 하나를 고르면 서버가 시드 `buy|m우편 번호|유니크`로 **고대**(모든 능력치 최대치) 유니크를 만들어 돌려주고, 그 시드를 `bought_items` 표에 남겨요. 레벨은 그 유니크가 나오는 헬 층 (125 + 보스 층), 헬 아이템과 같은 규칙
- 랭킹·거래소는 `bought_items`에 있는 시드만 인정해요 (위조 불가). 최고 층보다 레벨이 높아도 인정. 랭킹에는 **💰 구매 아이템**으로 표시돼요 (최고 층 기록의 장비·최고 아이템)
- 저장하는 것: 우편·시드·사람 키(HMAC)뿐. Xsolla 사용자 ID·이메일·토큰은 저장하지 않아요
- 상자를 꺼냈는데 우편을 못 넣은 경우(DB 오류)는 서버 로그에 `[ubox] consumed but mail failed`가 남아요 → 운영자가 다시 넣어 줘야 해요
- 테스트로 같은 계정이 다시 사려면: Xsolla 관리자 API **Refresh purchase limit** (`user_external_id` = 그 사람의 Xsolla 로그인 사용자 ID). 환불해도 구매 제한은 자동으로 풀리지 않아요 (Xsolla 규칙)
- 설정: `config.php`의 `'ubox_sku'` (기본 `ancient_unique_box`)

## 하루 입장과 광고 보상

- **1층 문으로 새로 시작할 때만** 하루 입장 횟수를 세요. 하루 **5회 무료**, 그 뒤엔 광고를 봐야 들어가요 (포탈 층으로 다시 들어가는 건 세지 않아요)
- 광고로 대신할 수 있는 것 (캐시로 하는 방법은 그대로): **부활 (하루 상한 없음, 한 판에 한 번은 게임이 지킴, dc#162)**, **거래 수수료 면제 하루 3회**. 광고 입장은 하루 30회까지
- 부활한 판에서 세운 층 기록은 장비 기록(`stage_gear`)에 `"revived":true`가 같이 남아, 랭킹·플레이어 정보에 `revived`로 보여요 (dc#162)
- 하루는 **한국 시간 자정**에 바뀌어요. 개발자 계정은 입장 제한이 없어요
- 광고를 끝까지 봤다는 신호는 브라우저에서 와서 서버가 확인할 수 없어요. 그래서 광고를 시작할 때 티켓을 주고, `ad_min_seconds`(기본 5초)가 지나야 쓸 수 있게 하고, 티켓은 한 번만·그날만 쓰고, 종류마다 하루 상한을 둬요
- 기록: `daily_entries`(사람별 하루 무료 입장 수), `ad_tickets`(광고 티켓). 3일 지난 티켓은 지워요
- 광고 종류는 게임의 `ads-config.js`: 구글 AdSense **H5 게임 광고(보상형, Ad Placement API)**, 승인 받음 (게시자 ID는 `ads.txt`와 같음)
  - 구글이 "보여 줄 광고가 없어요"라고 답하면(notReady 등) 5초 안내 화면으로 대신하고 보상은 그대로
  - 광고 차단으로 보이면(광고 스크립트를 못 불러옴 · 6초 동안 구글이 아무 답도 없음) 안내 화면 없이 **보상 없음** (dc#183)
  - 주소 끝에 `?adtest=1`을 붙이면 구글 테스트 광고 (수익 없음)

## 계정 저장 (가방·진행 상황)

로그인한 사람의 **가방, 장착 장비, 강화석, 도감, 진행 중인 판(층·골드·레벨), 상점 상자 보관함**을 서버에 저장해요 (`profile.php`). 같은 계정이면 웹·앱·다른 기기에서 같은 데이터를 써요.

**펫** (dc#164)은 따로 서버가 관리해요 (`pets.php`, 표 `pets`·`pet_prefs`). 게임이 펫을 얻으면 `pet_claim`으로 알리고, 서버는 몬스터 id·이벤트 기간(이벤트 모습)·떨어뜨린 종류에 맞는 등급·같은 펫 한 번·하루 20마리를 확인해요. 고정은 `pet_set`, 목록은 `pets`. 게스트는 그 기기에만 두었다가 계정을 연결하면 올려요.

- `GET ?r=profile` → `{ rev, data }` / `POST ?r=profile { rev, data }` → `{ ok, rev }`
- `rev`(저장 번호)가 서버와 같을 때만 덮어써요. 다른 기기가 먼저 저장했으면 `{ ok: false, conflict: true, rev, data }`로 서버 내용을 돌려주고, 게임은 그걸로 바꿔요 (두 기기가 서로의 저장을 지우지 않게)
- 요청을 줄이려고 게임은 **중요한 변경**(아이템 얻기·팔기·장착·강화, 층 이동, 포탈, 쓰러짐·부활, 골드 거래)은 2초 모았다가, **이동·전투**(HP 등)는 1분에 한 번 올려요. 탭을 닫거나 숨길 때·로그아웃할 때는 바로 올리고, 지난번에 올린 것과 같으면 보내지 않아요. 서버가 안 되면 15초마다 다시 시도해요
- 계속 플레이하는 사람 1명이 1시간에 약 60번 정도 보내요
- 처음 한 번은 그 브라우저에 있던 가방을 올려요. 예전 방식(Xsolla 계정 속성)에 저장된 진행 상황이 있으면 그걸 이어서 올려요
- 게스트는 서버에 저장하지 않아요 (그 기기에만). 계정을 연결하면 게스트 장비가 계정으로 옮겨져요
- 얻은·버린 기록(log)은 커서 브라우저에만 둬요. 아이템 위조는 지금처럼 랭킹·거래소에서 시드로 검증해요
- 기록: `profiles` 표 (사람 키는 HMAC, 내용은 JSON). 한 사람당 200KB까지

## 운영자 선물 (테스터·이벤트 지급)

서버에서 명령으로 특정 사용자의 우편함에 골드·캐시를 넣어요. 웹으로는 열리지 않아요.

```bash
cd /var/www/html/ranking
sudo -u www-data php gift.php <이메일> <골드> <캐시> "메모" [--en "English note"] [--ja "日本語メモ"]
# 예) sudo -u www-data php gift.php tester@example.com 99999 99999 "테스터 지급"
#     sudo -u www-data php gift.php player@example.com 5000 0 "이벤트 보상" --en "Event reward" --ja "イベント報酬"
# --en·--ja: 영어·일본어 화면에서 보일 메모 (없으면 한국어 메모가 그대로 보임). 메모를 빼면 "운영자 선물"(게임이 언어별로 보여줌)
```

- 이메일 원본은 저장하지 않아요. 랭킹 기록의 이메일 HMAC으로 사람을 찾아서, **그 계정으로 로그인해 한 번이라도 플레이한 사용자**만 찾을 수 있어요 (개발자 계정은 랭킹에 저장되지 않아서 못 찾아요)
- 받는 사람이 로비 우편함에서 "받기"를 누르면 골드는 지금 판에 더해지고(쓰러진 판이면 새로 시작하거나 부활한 뒤), 캐시는 서버가 Xsolla로 지급해요 (`xsolla_api_key` 필요)
- 골드는 판마다 따로라서, 쓰러진 뒤 새로 시작하면 사라져요. 캐시는 계정에 남아요
- 기록은 `mail` 표에 `kind = 'gift'`로 남아요

### "받기"가 서버 오류로 멈췄을 때

캐시는 들어왔는데 골드·아이템이 안 들어오고 우편이 그대로 남아 있으면(예전 버전의 "database is locked" 오류), 그 사람이 캐시를 받은 걸 확인한 뒤:

```bash
sudo -u www-data php gift.php --resume <이메일>
```

캐시는 이미 받은 것으로 표시하고, 다음 "받기"에서 골드·아이템만 들어가요 (캐시를 다시 지급하지 않아요).
지금 버전은 캐시를 지급하거나 받은 순간을 바로 기록해서, 중간에 오류가 나도 다음 "받기"나 1분 뒤 자동으로 마무리돼요.

## 디스코드 상점 봇 로그인 확인 (bot_auth.php)

Xsolla Bot in Discord에서 플레이어가 `/shop`에 플레이어 ID(게임 계정 줄의 "🆔 플레이어 ID")를 넣으면 Xsolla가 이 주소로 물어봐요. Publisher Account → Storefront → Xsolla Bot in Discord → Settings → **User authentication webhook**에 `https://apacimtest.com/ranking/bot_auth.php`를 넣어요.

- 형식: [웹샵 사용자 확인 웹훅](https://developers.xsolla.com/webhooks/user-validation/user-validation-in-webshop). 요청 `{"user": {"id"}, "settings": {...}}`
- 게임에 로그인한 적 있는 ID → `200 {"user": {"id": "..."}}`, 모르는 ID → `404 INVALID_USER`, 형식 오류 → 400
- 서명 방식이 문서에 없어서 서명이 없어도 처리하고, 서명 상태만 로그에 남겨요 (`sig=none` / `sig=ok:webhook_secret` / `sig=other`). **2026-11-10 확인: 봇은 서명을 보내지 않아요(`sig=none`).** 그래서 `bot_auth_require_sig => true`를 켜면 봇 로그인이 모두 막혀요
- `bot_auth_ips`(쉼표로 여럿)를 넣으면 그 IP 말고는 403. 문서에는 34.102.38.178로 나오지만 **실제로 온 IP는 34.45.1.118**(구글 클라우드, `Go-http-client/1.1`)이에요. IP가 바뀌면 봇이 막히니 켤 때는 로그로 IP를 먼저 확인하세요
- 로그: `sudo grep -h '\[bot_auth\]' /var/log/apache2/*error*.log | tail` (결과와 서명 상태만, ID·IP는 남기지 않음)
- 로그 파일: 아래 "운영자 로그 파일" (종류 **bot_auth**)
- 결제 중 확인(`user_validation`)과 결제 웹훅은 그대로 `webhook.php`
- `webhook.php`의 사용자 확인은 결과와 요청 모양(항목 이름만)·ID 종류를 남겨요 (dc#176). 디스코드 봇 · 웹훅 시험 버튼 · 결제 중 확인을 구분할 때:
  `sudo grep -h '\[webhook\] user_validation' /var/log/apache2/*error*.log | tail` → `ok|unknown fields=… id=uuid|test|other` (ID·이메일·IP 값은 남기지 않음)

### 운영 메모: 봇이 "External authorization service is unavailable"을 낼 때 (2026-11-10)

증상: 디스코드 `/shop` 로그인이 위 오류로 실패하고, 봇 주소를 webhook.php · bot_auth.php · 다른 주소로 바꿔도 접속 로그·PHP 로그에 봇 요청이 하나도 없어요. Publisher Account의 웹훅 시험 버튼(185.30.21.x)은 정상으로 들어와요.

원인: 봇의 요청 프로그램(Go)이 **HTTPS 인증서를 믿지 못해 요청을 보내기 전에 연결을 끊었어요.** 당시 인증서는 Let's Encrypt의 새 ECDSA 계열(YE1 → Root YE → ISRG Root X2)이었어요. 브라우저·curl·openssl은 이 인증서를 정상으로 봐서 겉으로는 문제가 안 보여요. 요청 전에 끊기니 주소를 바꿔도 결과가 같았어요(설정이 안 바뀐 게 아니었음).

해결: 인증서를 **RSA + ISRG Root X1** 계열로 다시 받음 (이후 자동 갱신도 RSA로 이어짐)

```bash
sudo certbot renew --cert-name apacimtest.com-0001 --key-type rsa --preferred-chain "ISRG Root X1" --force-renewal
sudo systemctl reload apache2
# 확인: 맨 위가 ISRG Root X1이면 됨 (YR2 → Root YR → ISRG Root X1)
echo | openssl s_client -connect apacimtest.com:443 -servername apacimtest.com -showcerts 2>/dev/null | grep -E '^ *[0-9]+ s:|^ *i:'
```

인증서를 다시 만들거나 서버를 옮길 때도 `--key-type rsa`를 지키세요. ECDSA로 돌아가면 같은 문제가 다시 생길 수 있어요.

다시 생겼을 때 확인하는 법 (접속 로그에 아무것도 없을 때):

```bash
# 1) 연결이 서버까지 오는지: /shop을 누르는 동안 34.x 주소의 연결이 보이면 옴
sudo timeout 60 tcpdump -ni any 'tcp port 443 and net 34.0.0.0/8'
# 2) 왜 끊기는지: HTTPS 자세한 로그를 잠깐 켜고 /shop 한 번 → 끄기
echo 'LogLevel warn ssl:info' | sudo tee /etc/apache2/conf-available/ssl-debug.conf
sudo a2enconf ssl-debug && sudo systemctl reload apache2
sudo grep -hE 'AH02008|alert' /var/log/apache2/*error*.log | tail   # "alert bad certificate (42)"면 인증서 문제
sudo a2disconf ssl-debug && sudo systemctl reload apache2
```

## 운영자 로그 파일 (filelog.php, dc#180 · dc#181)

운영자 로그 보기 페이지 `logch.php`가 읽는 `/var/www/html/logs/연/월/<종류>-YYYY-MM-DD.log`(한국 시간 하루 한 파일)에 **받은 내용 · 보낸 내용**을 한 건씩 남겨요. logch.php 종류(prefix)에 **webhook**(결제 웹훅 · 사용자 확인)과 **bot_auth**(디스코드 봇 로그인)가 생겨요.

```
[2026-11-16 14:54:01][order_paid][204]{
    "request": { "notification_type": "order_paid", "items": [{ "sku": "skin_bolt_blue", "quantity": 1 }], "order": { "id": 123456, … },
                 "user": { "external_id": "e8abac14****", "email": "p***@xsolla.com", "country": "KR" }, … },
    "response": null,
    "meta": { "ip": "185.30.21.18", "ua": "XsollaAgent/1.0" }
}
```
- 머리: `[시각 KST][알림 종류][상태 코드]`. 204는 성공(보낸 내용 없음), 400 등은 `response`에 오류 코드
- **개인정보는 가려요** (사용자 정보는 운영자도 긴급할 때만): 이메일 `ab***@도메인`, 사용자 ID 앞 8자리, IP 앞 두 자리(`8.29.*.*`), 이름·전화·우편번호·주소는 첫 글자만, 토큰·서명·카드 값은 `[지움]`. 상품·수량·금액·주문 번호·거래 번호·나라는 그대로
- bot_auth는 `meta`에 이유(`ok` · `unknown` · `format` · `json` · `no-id` · `project` · `sig` · `ip` · `method` · `size`)와 서명 상태
- 다른 폴더: config에 `'file_log_dir' => '/경로'` (예전 이름 `bot_auth_log_dir`도 돼요), 끄려면 `''`. 폴더는 웹 서버(www-data)가 쓸 수 있어야 해요
- **logch.php는 로그인 없이 열리는 페이지예요.** 가려도 주문·상품 내용은 보이니 Basic 인증이나 IP 제한으로 막아 두세요

## Xsolla 웹훅 (webhook.php)

Store 프로젝트(`xsolla_project_id`, 기본 317991)의 웹훅을 받는 주소예요. 예: `https://apacimtest.com/ranking/webhook.php`

- **장비 상자 (2단계)**: 캐시로 산 장비 상자(`box_equipment_N`)는 `order_paid`가 오면 서버가 열어서 그 사용자의 **우편함**에 넣어요 (우편 종류 `box`)
  - 결과는 주문 번호로 정해져요 (시드 `box|o주문 번호|순번`, 예전에 상점이 브라우저에서 열던 것과 같은 아이템). 레벨은 계정 저장본의 최고 층
  - 규칙 개정 `BOX_REV` (r9부터 레전더리·세트만, 고대 10%). `box_items`에 연 아이템 ID가 남아서, 같은 시드를 다른 개정·레벨로 바꿔 내면 거절해요 (기록 없는 예전 시드는 r8까지만)
  - 상점은 `api.php?r=box_order&order=…`로 결과를 받아 보여줘요 (최대 20초 기다리고, 그래도 안 오면 "곧 우편함에 도착" 안내)
  - 환불(`order_canceled`)이 오면 아직 받지 않은 상자 우편은 회수하고, 이미 받은 아이템은 랭킹·거래소에서 인정하지 않아요 (`box_items.state = revoked`)
  - **예전 상자 시드 좁히기**: 웹훅 전에는 상점이 브라우저에서 상자를 열어서 서버 기록이 없음 → 처음엔 환불된 것만 빼고 모든 상자 시드를 인정.
    `admin.php boxes legacy`로 서버에 남은 예전 상자 아이템(계정 저장본·랭킹 장비·거래소·우편)을 세어 보고, `--apply`로 등록하면서 좁히기를 켜요.
    그 뒤로는 서버가 지급했거나 등록된 상자 시드만 인정 (지어낸 주문 번호의 상자 아이템은 랭킹·거래소에서 거절). 되돌리기: `admin.php boxes strict off`
  - 캐시(가상 화폐)·고대 유니크 선택 상자(현금)는 지금처럼: 캐시는 Xsolla가 직접 넣고, 선택 상자는 우편함을 열 때 서버가 Xsolla 인벤토리에서 꺼내요
- 기록
  - `user_validation` → 게임에 로그인한 적 있는 사용자면 204, 아니면 `400 INVALID_USER` (Xsolla 테스터의 "없는 사용자" 확인). 게임은 로그인하면 맨 먼저 계정 저장본을 불러오는데, 그때 사용자 HMAC 키를 `known_users`에 남겨요. 상점 로그인도 게임을 거치므로 사기 전에 남아요
  - `order_paid`·`order_canceled` → 주문 번호로 한 번만 기록 / `payment`·`refund`(예전 방식 프로젝트) → 거래 번호로 한 번만 기록 / 그 밖 → 204
  - 같은 웹훅이 다시 와도(Xsolla 재전송) 204만 돌려주고 두 번 기록·지급하지 않아요 (기록과 지급은 한 트랜잭션, 중간에 실패하면 500 → Xsolla가 다시 보냄)
  - 다른 프로젝트 번호가 적힌 웹훅은 400으로 거절해요
- **서명**: `Authorization: Signature <sha1(받은 본문 + 비밀 키)>`. 틀리면 `400 INVALID_SIGNATURE`. 비밀 키가 설정되지 않았으면 `500 NOT_CONFIGURED`
- **로그**: 400·500은 원인 코드와 웹훅 종류만 Apache 오류 로그에 남겨요: `sudo grep -h '\[webhook\]' /var/log/apache2/*error*.log | tail`
- **개인정보**: 이메일·IP·사용자 ID 원본은 저장하지 않아요. 사용자는 게임과 같은 HMAC 키로만, 주문은 SKU·수량·금액·sandbox 여부만 (`xsolla_events` 표)

### 켜는 순서 (웹훅이 오류를 내면 결제가 막힐 수 있어서 이 순서로)

1. `webhook.php`를 서버에 올리기 (아래 "업데이트")
2. Publisher Account → 프로젝트 → 프로젝트 설정 → 웹훅의 **비밀 키**를 `config.php`에 넣기: `'webhook_secret' => '...'` (저장소·채팅에 올리지 않기)
3. 서버에서 서명이 맞는 가짜 웹훅으로 확인 (키는 화면에 나오지 않음). 없는 사용자라 `INVALID_USER … 400`이 나와야 함 (서명은 통과).
   `INVALID_SIGNATURE`가 나오면 서명 계산이 서버와 다른 것
   ```bash
   cd /var/www/html/ranking
   B='{"notification_type":"user_validation","settings":{"project_id":317991},"user":{"id":"selftest"}}'
   S=$(sudo php -r '$c = require "config.php"; echo sha1($argv[1] . $c["webhook_secret"]);' "$B")
   curl -s -w ' %{http_code}\n' -X POST -H "Authorization: Signature $S" -H 'Content-Type: application/json' --data "$B" https://apacimtest.com/ranking/webhook.php
   ```
   Xsolla 테스터가 보낸 요청의 서명이 이 서버의 키와 맞는지 보려면 (본문은 테스터에 나온 그대로, 서명은 Authorization 값):
   ```bash
   sudo php -r '$c = require "config.php"; echo sha1($argv[1] . $c["webhook_secret"]) === $argv[2] ? "키 같음\n" : "키 다름\n";' '<본문>' '<서명>'
   ```
4. Publisher Account에서 이 프로젝트의 웹훅 주소만 `https://apacimtest.com/ranking/webhook.php`로 바꾸고 "테스트" 보내기 → sandbox 결제 한 번
5. 받은 기록 보기: `sudo -u www-data php admin.php webhooks [개수]` (`[캐시]`는 캐시로 산 주문, `→ 우편함 지급`·`→ 회수`는 장비 상자)

## 랭킹 관리 (admin.php)

지금 시즌(정식 v1, 표 이름 v4) 기록을 보거나, 규칙에 맞지 않는 기록(예: 예전 장비를 끼고 올라간 기록)을 지울 때 써요. 서버에서 명령으로만 실행돼요.

```bash
sudo -u www-data php admin.php list [개수] [시즌]      # 층 랭킹: 순위, 이름, 최고 층, 공개 ID (시즌 v4 = 정식 v1 기본, nm 나이트메어, v3 = 클로즈 베타)
sudo -u www-data php admin.php remove <공개ID> [시즌]  # 그 사람의 그 시즌 기록만 지움 (다른 시즌 기록은 그대로)
sudo -u www-data php admin.php webhooks [개수]         # Xsolla 웹훅 기록 최근 순 (종류, 주문·거래 번호, sandbox 여부, SKU×수량, 금액)
sudo -u www-data php admin.php boxes                   # 장비 상자 시드: 좁혔는지, 서버 기록 수 (지급·환불·예전 등록)
sudo -u www-data php admin.php boxes legacy [--apply]  # 예전 상자 아이템 세기 / 등록하고 좁히기
sudo -u www-data php admin.php boxes strict off        # 좁히기 끄기 (되돌리기)
sudo -u www-data php admin.php event-settle            # 교환 기간이 끝난 이벤트 재화를 모두 한꺼번에 캐시 우편으로 (안 해도 각자 접속할 때 자동)
```

## 업데이트

서버에 이미 올려 둔 경우, 새 파일만 덮어써요 (`config.php`와 `data/`는 그대로).

```bash
cd /tmp && rm -rf dungeon && git clone --depth 1 https://github.com/hucksoon/dungeon-crawler.git dungeon
sudo cp /tmp/dungeon/ranking-php/api.php /tmp/dungeon/ranking-php/rules.php /tmp/dungeon/ranking-php/market.php /tmp/dungeon/ranking-php/gift.php /tmp/dungeon/ranking-php/ads.php /tmp/dungeon/ranking-php/bonus.php /tmp/dungeon/ranking-php/event.php /tmp/dungeon/ranking-php/profile.php /tmp/dungeon/ranking-php/pets.php /tmp/dungeon/ranking-php/admin.php /tmp/dungeon/ranking-php/webhook.php /var/www/html/ranking/
```

DB 표는 다음 요청 때 새 칸이 자동으로 추가돼요.

일반 던전이 50층이 된 업데이트(dc#98)는 첫 요청 때 정식 v1 표(`players_v4`)의 기록 층을 50층 기준으로 한 번 바꿔요 (`meta` 표에 `floors50`으로 남아서 다시 하지 않음. 클로즈 베타·나이트메어·헬 표는 그대로). 덮어쓰기 전에 DB 폴더를 웹 루트 밖에 복사해 두면 안전해요:

```bash
sudo cp -a /var/www/html/ranking/data ~/ranking-data-before50
```

PATH_INFO를 지원하는 서버면 `api.php/api/score` 형식도 돼요. 게임은 주소가 `.php`로 끝나면 `?r=` 형식을 써요.

## DB

- 기본: SQLite 파일 `data/ranking.sqlite` (표는 처음 요청 때 자동 생성)
- MySQL: `config.php`의 `db_dsn`, `db_user`, `db_pass`를 바꾸면 돼요 (표 자동 생성은 같아요. MySQL은 테스트하지 않았어요)

## 긴급 확인

DB에는 이메일 원본이 없고 `email_hmac`만 있어요. `hash_key`를 가진 사람만 찾을 수 있어요.

```bash
RANKING_HASH_KEY=<hash_key> node tools/ranking-lookup.mjs someone@example.com
# 출력된 SELECT 문을 서버 DB에서 실행 (SQLite: sqlite3 data/ranking.sqlite "<SELECT 문>")
```
