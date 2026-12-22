# lotto-data-crawler

Lottery draw results as plain JSON, refreshed automatically and committed to this repository.
Covered games: **Korea Lotto 6/45**, **US Powerball**, **US Mega Millions**, **EuroMillions**, **France Loto**,
**Germany LOTTO 6aus49**, **Eurojackpot**, **Brazil Mega-Sena / Lotofácil / Quina** and **Taiwan 大樂透 / 威力彩 (updates paused)**.
Read the files directly from GitHub or through the jsDelivr CDN.

> **Unofficial copy. Verify with official operators. Statistics are for fun; draws are independent and unpredictable.**

> 한국어 요약은 [아래](#한국어-요약)에 있습니다.

## Games and files

| game id | Game | Source | From | Draws (local time) |
|---|---|---|---|---|
| `kr-lotto645` | Lotto 6/45 (Korea) | dhlottery.co.kr | round 1 (2002-12-07) | Sat ~20:35 KST |
| `us-powerball` | Powerball | data.ny.gov `d6yy-54nr` | 2010-02-03 | Mon, Wed, Sat 22:59 ET |
| `us-megamillions` | Mega Millions | data.ny.gov `5xaw-6ayf` | 2002-05-17 | Tue, Fri 23:00 ET |
| `eu-euromillions` | EuroMillions | fdj.fr history archives | 2004-02-13 | Tue, Fri ~21:00 CET |
| `fr-loto` | Loto (France) | fdj.fr Loto history archives | 1976-05-19 | Mon, Wed, Sat ~20:30 CET |
| `de-lotto6aus49` | LOTTO 6aus49 (Germany) | lotto.de statistics JSON | 1955-10-09 | Wed ~18:25, Sat ~19:25 CET |
| `de-eurojackpot` | Eurojackpot | lotto.de statistics JSON | 2012-03-23 | Tue, Fri ~20:00 CET |
| `br-megasena` | Mega-Sena (Brazil) | Caixa results API | round 1 (1996-03-11) | Tue, Thu 21:00, Sun BRT |
| `br-lotofacil` | Lotofácil (Brazil) | Caixa results API | round 1 (2003-09-29) | Mon–Fri 21:00, Sun BRT |
| `br-quina` | Quina (Brazil) | Caixa results API | round 1 (1994-03-13) | Mon–Fri 21:00, Sun BRT |
| `tw-lotto649` | 大樂透 Lotto 6/49 (Taiwan, **paused**) | [Official results](https://www.taiwanlottery.com/lotto/result/lotto649) | **2007-01-02** (see below) | Tue, Fri 20:30 TST |
| `tw-superlotto638` | 威力彩 Super Lotto (Taiwan, **paused**) | [Official results](https://www.taiwanlottery.com/lotto/result/super_lotto638) | 2008-01-24 (first draw) | Mon, Thu 20:30 TST |

- **Taiwan updates paused.** The API has returned HTTP 403 since December 2026. Scheduled runs and explicit `--games` updates and probes skip both games without making requests. In [data/index.json](data/index.json), `status: "paused"` marks the retained histories, `latestDate` is the last stored draw date and `sourceUrl` links to official results.
- **Taiwan 大樂透** started in 2004, but Taiwan Lottery publishes downloadable yearly archives only from 2007, so the history here starts on 2007-01-02.
- Brazil has had no Saturday draws since 2026-07 (from the operator's recent results).
- `de-*` and `br-*` are loaded once by the resumable backfill (below). Until that has finished for a game,
  its folder is missing from `data/` and from `index.json`.

```
data/
  index.json                 games, draw counts, latest draw date/round, update time
  <game>/draws.json          full history, oldest first
  <game>/latest.json         the most recent draw only
  <game>/stats.json          ready-to-use frequency statistics
```

### `draws.json`

```jsonc
{
  "game": "kr-lotto645",
  "name": "Lotto 6/45 (Korea)",
  "source": "dhlottery.co.kr",
  "sourceUrl": "https://www.dhlottery.co.kr/lt645/result",
  "updatedAt": "2026-11-27T06:47:48.910Z",   // changes only when the draw list changed
  "disclaimer": "Unofficial copy. ...",
  "draws": [
    {"round":1,"date":"2002-12-07","numbers":[10,23,29,33,37,40],"bonus":16,"extra":{"firstPrizeWinners":0,"firstPrizeAmountKRW":0}}
  ]
}
```

Every draw has `date` (`YYYY-MM-DD`, the draw date in the operator's local time) and `numbers` (main numbers, ascending).

| game | `round` | `bonus` | `extra` |
|---|---|---|---|
| `kr-lotto645` | yes, 1, 2, 3, ... | bonus number (from the same 1–45 pool) | `firstPrizeWinners`, `firstPrizeAmountKRW` (per winner) |
| `us-powerball` | no | Powerball | `multiplier` (Power Play, when present), `doublePlay: {numbers, bonus}` (when present) |
| `us-megamillions` | no | Mega Ball | `multiplier` (Megaplier, when present) |
| `eu-euromillions` | no | **array** of the 2 Lucky Stars, ascending | none |
| `fr-loto` | no | to 2008-10-04: complementary number (same 1–49 pool); from 2008-10-06: numéro chance 1–10 | `drawId` (FDJ `annee_numero_de_tirage`), `secondDraw: {numbers, bonus}` (old era, 1990-09 to 2008-10, the 2nd draw of the day). The 2019+ "second tirage" and Grand/Super Loto are not included |
| `de-lotto6aus49` | no | **none** (no `bonus` key) | `superNumber` (Superzahl 0–9, from 1991), `zusatzzahl` (until 2013), `secondDraw: {numbers, zusatzzahl}` (Wednesday draw B, until 2013) The Wednesday "7 aus 38" game (1982-04-28 to 1986-05-28, 214 draws), which lotto.de lists under 6aus49, is excluded; Wednesday 6aus49 starts 1986-06-04 |
| `de-eurojackpot` | no | **array** of the 2 Euro numbers, ascending | none |
| `br-megasena`, `br-lotofacil`, `br-quina` | yes, Caixa contest number 1, 2, 3, ... | **none** | `firstPrizeWinners`, `firstPrizeAmountBRL` (per winner). Quina's special second draw is not included |
| `tw-lotto649` | no | special number (特別號, same 1–49 pool) | `period` (期別, e.g. 115000108) |
| `tw-superlotto638` | no | second-zone number (第二區) 1–8 | `period` |

### `latest.json`

The same header fields plus `"draw": { ...the last element of draws... }`.

### `stats.json`

Computed **only over draws played under the current rules** (`rules.since`, see below).

| field | meaning |
|---|---|
| `rules` | `since` date, main and bonus `count`, `min`, `max` (`bonus` is `null` for games without a bonus) |
| `drawCount`, `firstDate`, `lastDate` (`firstRound`, `lastRound` for Korea) | the draws counted |
| `main[]`, `bonus[]` (empty without a bonus) | one row per number: `n`, `all`, `last52`, `last100` (times drawn in all / last 52 / last 100 draws), `lastSeenDate`, `lastSeenRound` (Korea), `drawsSince` (0 = in the latest draw, `null` = never) |
| `oddEven.{all,last52,last100}` | `{ "<odd count>": <draws> }`: how many draws had k odd main numbers |
| `ranges.buckets` | `["1-10","11-20",...]` |
| `ranges.{all,last52,last100}` | main numbers that fell in each bucket |

### Rule changes

Validation applies the number ranges that were in force on each draw date. Statistics use only the latest era.

| game | era (first draw) | main | bonus |
|---|---|---|---|
| Lotto 6/45 | 2002-12-07 | 6 of 1–45 | 1–45 (not one of the main numbers) |
| Powerball | data from 2010-02-03 | 5 of 1–59 | 1–39 |
| | 2012-01-15 | 5 of 1–59 | 1–35 |
| | **2015-10-07** (stats) | 5 of 1–69 | 1–26 |
| Mega Millions | 2002-05-17 | 5 of 1–52 | 1–52 |
| | 2005-06-22 | 5 of 1–56 | 1–46 |
| | 2013-10-22 | 5 of 1–75 | 1–15 |
| | 2017-10-31 | 5 of 1–70 | 1–25 |
| | **2025-04-08** (stats) | 5 of 1–70 | 1–24 |
| EuroMillions | 2004-02-13 | 5 of 1–50 | 2 of 1–9 |
| | 2011-05-10 | 5 of 1–50 | 2 of 1–11 |
| | **2016-09-27** (stats) | 5 of 1–50 | 2 of 1–12 |
| Loto (France) | 1976-05-19 (to 2008-10-04) | 6 of 1–49 | complementary 1–49 (not one of the main numbers) |
| | **2008-10-06** (stats) | 5 of 1–49 | numéro chance 1–10 |
| LOTTO 6aus49 | **1955-10-09** | 6 of 1–49 | none |
| Eurojackpot | 2012-03-23 | 5 of 1–50 | 2 of 1–8 |
| | 2014-10-10 | 5 of 1–50 | 2 of 1–10 |
| | **2022-03-25** (stats) | 5 of 1–50 | 2 of 1–12 |
| Mega-Sena | **1996-03-11** | 6 of 1–60 | none |
| Lotofácil | **2003-09-29** | 15 of 1–25 | none |
| Quina | **1994-03-13** | 5 of 1–80 | none |
| 大樂透 | data from 2007-01-02 | 6 of 1–49 | special number 1–49 (not one of the main numbers) |
| 威力彩 | **2008-01-24** | 6 of 1–38 | 1 of 1–8 (second zone) |

The era start dates of the new games were cross-checked against the data: Eurojackpot Euro numbers
reach 9–10 only from 2014-10-10 and 11–12 only from 2022-03-25, France switches to 5 numbers on 2008-10-06.

## Using it (jsDelivr)

```js
const base = 'https://cdn.jsdelivr.net/gh/jungmonster/lotto-data-crawler@main/data';
const index = await (await fetch(`${base}/index.json`)).json();
const { draw } = await (await fetch(`${base}/kr-lotto645/latest.json`)).json();
const stats = await (await fetch(`${base}/us-powerball/stats.json`)).json();
```

jsDelivr caches `@main` for up to about 12 hours. Check `updatedAt` / `latestDate`; for fresher data
pin a commit (`@<sha>`) or purge `https://purge.jsdelivr.net/gh/jungmonster/lotto-data-crawler@main/data/<file>`.
After each successful push, `scripts/publish.sh` purges the changed files and `index.json` (`scripts/purge-jsdelivr.sh`, best effort),
so `@main` usually serves new draws within minutes. / 푸시가 성공하면 바뀐 파일과 index.json 의 jsDelivr 캐시를 비운다(실패는 무시).

## How it updates

| what | where | when |
|---|---|---|
| Powerball, Mega Millions, EuroMillions, Loto (France) | GitHub Actions (`.github/workflows/update.yml`) | daily 10:30 and 16:30 UTC, plus manual `workflow_dispatch` |
| Korea, Germany, Brazil | a machine with a Korean IP (`scripts/run-local.sh` → `scripts/update-local.mjs`, launchd) | **daily 10:00 KST**, plus Saturday 22:30 KST for Korea |

| Actions cron (UTC) | KST | catches |
|---|---|---|
| `30 10 * * *` | 19:30 | Mega Millions of the previous night (data.ny.gov ~4–5 h after the 23:00 ET draw), EuroMillions and Loto of the previous evening |
| `30 16 * * *` | 01:30 (+1 day) | Powerball of the previous night (data.ny.gov ~10 h after the 22:59 ET draw), retry of everything |

Korea is not fetched from GitHub Actions because dhlottery.co.kr may block foreign IPs.
Germany and Brazil work from Korea but have **not yet been verified from GitHub's US runners**, so they run
locally for now; use the probe below to test them on Actions before moving them.

| local run (KST) | catches |
|---|---|
| daily 10:00 | Germany: 6aus49 Wed/Sat and Eurojackpot Tue/Fri evening CET (= ~02:00–05:00 KST next day); Brazil: 21:00 BRT draws (= 09:00 KST next day) and Sunday draws |
| Saturday 22:30 | Korea Lotto (draw ~20:35 KST); the daily 10:00 run retries. A fetch error before a draw is due is logged as WARN without an alert |

A run without new draws changes no file and makes no commit, so running every day is harmless (about 10 requests).

### Probe a source from GitHub Actions

Actions → **update** → **Run workflow** → `probe_games` = game ids, comma-separated (e.g. `de-lotto6aus49,br-megasena`),
or `local` for every locally fetched game. The `probe` job fetches only a few recent draws, validates them and compares them
with the committed data; it writes and commits nothing and may run from any branch. Leave `probe_games` empty for a normal update.
Locally: `node scripts/update.mjs --games local --probe`.

Each run: fetch → merge with existing data → validate → write. Validation checks the number count, ranges
(per rule era), duplicates, bonus/main clashes, strictly increasing dates, maximum gap between draws,
consecutive rounds (Korea and Brazil, starting at 1), no bonus where the game has none, no future dates and that the history never shrinks.
**If validation fails nothing is written and the process exits with code 1.** A commit is made only when files changed.

Requests are kept small: data.ny.gov 1 request per game, FDJ the history page plus the newest archive
(all archives only on the first load: 6 for EuroMillions, 5 for Loto), dhlottery 10 rounds per request with 1.2 s between requests
(the first full load took 126 requests), lotto.de 1 history request + 1 per new draw (1 s apart),
Caixa 1 per new round (1.5 s apart).

### Taiwan annual manual import

Once a year, check the [data.gov.tw 72921 CSV](https://data.gov.tw/dataset/72921) for new yearly download links.
The portal updates irregularly. Use only publicly available files and leave the games paused. See the [manual steps in Korean](#대만-연간-csv-수동-적재).

### Initial load of Germany and Brazil (resumable backfill)

lotto.de and Caixa need one request per draw (Germany ≈ 7,100, Brazil ≈ 14,100), so the first load runs once,
separately from the scheduled job, with polite delays (lotto.de 1 s, Caixa 1.5 s; `--delay-ms` can only make it slower).
Progress is saved to `.cache/backfill/<game>.json` (git-ignored) every 25 draws, on errors and on Ctrl-C / `kill`; running
the same command again continues where it stopped. A failing request is retried with growing waits (1, 2, 4, 8, 15 min);
after 6 failures in a row it stops and can be resumed later. When everything is fetched it validates and writes
`data/<game>/` like a normal update (a validation failure keeps the checkpoint, so a rerun needs no network).

```sh
mkdir -p logs
nohup node scripts/backfill.mjs --games de-eurojackpot,de-lotto6aus49 --commit > logs/backfill-de.log 2>&1 &
nohup node scripts/backfill.mjs --games br-megasena,br-lotofacil,br-quina --commit > logs/backfill-br.log 2>&1 &
tail -f logs/backfill-*.log
```

`--commit` commits each finished game locally (`data/<game>` + `data/index.json`); it never pushes.

### Commands

Node.js 18.17+ with no dependencies (the ZIP reader uses `node:zlib`; Big5 file names and Berlin time zone use the
standard full-ICU build).

```sh
npm test                     # unit tests (offline fixtures)
node scripts/update.mjs      # Actions set: US, EuroMillions, France  (--games id,id|local|global  --data-dir dir  --dry-run  --probe)
node scripts/update-local.mjs  # local set: Korea, Germany, Brazil (from a Korean IP)
node scripts/update-kr.mjs   # Korea only
node scripts/backfill.mjs --games id,id [--commit]   # resumable first load of de-* / br-*
node scripts/rebuild.mjs     # regenerate latest/stats/index from draws.json, no network
```

### Local job (macOS)

```sh
git clone https://github.com/jungmonster/lotto-data-crawler.git && cd lotto-data-crawler
cp .env.example .env         # optional: TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID for failure alerts
scripts/run-local.sh         # try once by hand (needs push access to the repository)

# install the schedule: replace /path/to/lotto-data-crawler with the clone path
sed "s#/path/to/lotto-data-crawler#$PWD#g" launchd/com.lotto-data-crawler.kr.plist \
  > ~/Library/LaunchAgents/com.lotto-data-crawler.kr.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.lotto-data-crawler.kr.plist
# already installed an older version (Sat/Sun only)? reload it to get the daily 10:00 run:
#   launchctl bootout gui/$(id -u)/com.lotto-data-crawler.kr, then the sed + bootstrap lines above
launchctl kickstart gui/$(id -u)/com.lotto-data-crawler.kr   # run now to test
tail -f /tmp/lotto-data-crawler.kr.log
# uninstall: launchctl bootout gui/$(id -u)/com.lotto-data-crawler.kr
```

`run-local.sh` refuses to run on a dirty working tree, then pulls, fetches new draws (`update-local.mjs`), validates, commits and pushes.
Games whose backfill has not finished are skipped (`SKIP ... no data yet`), not reported as failures.
If the push is rejected (Actions pushed first) it drops its commit, pulls and runs again (up to 3 times).
On failure it sends a Telegram message when `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` are set, otherwise it prints to stdout.
The Mac's time zone must be KST and the Mac must be awake (launchd runs a missed job when the Mac wakes up).

## Sources and terms

| source | notes |
|---|---|
| [data.ny.gov](https://data.ny.gov/) – New York State Gaming Commission, Powerball [`d6yy-54nr`](https://data.ny.gov/d/d6yy-54nr), Mega Millions [`5xaw-6ayf`](https://data.ny.gov/d/5xaw-6ayf) | Open NY data; free reuse under the data.ny.gov terms of use, attribution recommended. |
| [dhlottery.co.kr](https://www.dhlottery.co.kr/) – Donghaeng Lottery, Lotto 6/45 results | Publicly published results. Unofficial copy; terms of reuse not confirmed. |
| [fdj.fr](https://www.fdj.fr/jeux-de-tirage/euromillions-my-million/historique) – FDJ EuroMillions draw history archives | Publicly downloadable archives. Unofficial copy; terms of reuse not confirmed. |
| [fdj.fr](https://www.fdj.fr/jeux-de-tirage/loto/historique) – FDJ Loto draw history archives | Publicly downloadable archives. Unofficial copy; terms of reuse not confirmed. |
| [lotto.de](https://www.lotto.de/) – Deutscher Lotto- und Totoblock, statistics JSON used by the site (`/api/stats/...`) | Not a documented public API; may change without notice. Unofficial copy; terms of reuse not confirmed. |
| [loterias.caixa.gov.br](https://loterias.caixa.gov.br/) – Caixa Econômica Federal, results API (`servicebus2.caixa.gov.br/portaldeloterias/api`) | Results JSON used by the official site. Unofficial copy; terms of reuse not confirmed. |
| [taiwanlottery.com](https://www.taiwanlottery.com/) – Taiwan Lottery Co., yearly result archives and monthly results | Publicly downloadable archives. Unofficial copy; terms of reuse not confirmed. |

This repository is an **unofficial copy** made for convenience. It may be late, incomplete or wrong.
**Always verify results with the official operator before relying on them** (in particular before claiming a prize).
Statistics are for entertainment only: every draw is independent and past results do not predict future ones.

## License

- **Code**: [MIT](LICENSE), © jungmonster.
- **Data** (`data/`): this project claims **no license or ownership** over the draw results. They remain subject
  to the terms of each source listed above. Please credit the original source when you reuse them.

## Trademarks

"Lotto 6/45", "Powerball", "Mega Millions", "EuroMillions", "Loto", "LOTTO 6aus49", "Eurojackpot", "Mega-Sena",
"Lotofácil", "Quina", "大樂透", "威力彩" and related names are trademarks of their respective
operators. They are used here only to identify the games. No logos are used, and this project is not affiliated
with, endorsed by or sponsored by any lottery operator.

---

## 한국어 요약

복권 당첨 번호를 주기적으로 받아 JSON 으로 커밋하는 공개 데이터 저장소입니다. jsDelivr 로 바로 읽을 수 있습니다.

> **비공식 사본입니다. 공식 결과는 반드시 운영사에서 확인하세요. 통계는 재미용이며 추첨은 독립적이고 예측할 수 없습니다.**

- **게임**: 한국 로또 6/45(`kr-lotto645`, 1회부터), 미국 파워볼(`us-powerball`, 2010-02-03부터), 메가밀리언(`us-megamillions`, 2002-05-17부터), 유로밀리언(`eu-euromillions`, 2004-02-13부터),
  프랑스 로또(`fr-loto`, 1976-05-19부터), 독일 로또 6aus49(`de-lotto6aus49`, 1955-10-09부터), 유로잭팟(`de-eurojackpot`, 2012-03-23부터),
  브라질 메가세나·로토파실·퀴나(`br-megasena`·`br-lotofacil`·`br-quina`, 1회부터), 대만 大樂透(`tw-lotto649`, **2007-01-02부터** — 2004년 시작이지만 연도별 아카이브가 2007년부터만 있다)·威力彩(`tw-superlotto638`, 2008-01-24 첫 회부터)
- **파일**: `data/index.json`(게임 목록·최신 회차·갱신 시각), `data/<game>/draws.json`(전체 이력), `latest.json`(최근 1회), `stats.json`(번호별 출현 횟수 전체/최근 52회/최근 100회, 마지막 출현일·회차, 경과 회차, 홀짝 분포, 10단위 구간 분포)
- **번호 형식**: `numbers` 는 오름차순 본번호, `bonus` 는 보너스(로또)·파워볼·메가볼 숫자, 유로밀리언은 별 2개 배열, 유로잭팟은 유로 번호 2개 배열,
  프랑스는 2008-10-04 까지 보조번호(같은 공)·이후 행운번호 1–10, 대만 大樂透는 특별번호(같은 공)·威力彩는 2구역 1–8.
  **독일 6aus49·브라질 3종은 `bonus` 키가 없다**(슈퍼넘버·추가번호·1등 정보는 `extra`). 브라질은 `round`(회차)가 있다. 독일 6aus49 에서 lotto.de 가 섞어 주는 수요일 "7 aus 38"(1982-04-28~1986-05-28, 214회)은 뺐다. 브라질은 같은 날 여러 회차가 있을 수 있다
- **규칙 변경**: 검증은 추첨일 당시 규칙으로, 통계는 **현재 규칙 구간만** 씁니다(파워볼 2015-10-07~, 메가밀리언 2025-04-08~, 유로밀리언 2016-09-27~, 프랑스 2008-10-06~, 유로잭팟 2022-03-25~). 위 "Rule changes" 표 참고
- **대만 갱신 중단** — 2026년 12월부터 공식 API가 HTTP 403을 반환해 두 게임은 정기 수집과 수동 갱신·시험에서 건너뜁니다. `data/index.json`의 `status`는 `paused`이며, `latestDate`는 마지막으로 저장한 추첨일, `sourceUrl`은 공식 결과 페이지입니다.
- **갱신**: 미국·유럽·프랑스는 GitHub Actions 가 매일 10:30·16:30 UTC(19:30·01:30 KST)에 실행. 한국(해외 IP 차단 가능성)과 독일·브라질(미국 러너 동작 미확인)은
  **한국 IP 머신**에서 `scripts/run-local.sh` 를 launchd 로 **매일 10:00**(전날 밤 독일·브라질 추첨) + 토 22:30(한국) 실행. 새 회차가 나올 때가 아닌데 출처가 응답하지 않으면 WARN 만 남기고 알리지 않는다(다음 실행에서 재시도). 새 회차가 없으면 커밋도 없다.
  plist 가 바뀌었으니 이미 설치했다면 `launchctl bootout` 후 위 설치 명령으로 다시 등록한다
- **Actions 시험(probe)**: Actions → update → Run workflow 에서 `probe_games` 에 게임 id(쉼표 구분) 또는 `local` 을 넣으면 최근 몇 회차만 받아 검증·비교하고 **커밋하지 않는다**. 결과를 보고 Actions 로 옮길지 정한다
- **초기 적재(독일·브라질)**: 회차마다 요청 1회(독일 약 7,100회, 브라질 약 14,100회)라 `scripts/backfill.mjs` 로 따로 한 번만 받는다. 독일 1초·브라질 1.5초 간격,
  `.cache/backfill/` 체크포인트로 중단 후 같은 명령으로 이어받기, 실패 시 1·2·4·8·15분 대기 후 재시도, `--commit` 이면 끝난 게임만 로컬 커밋(푸시 안 함)
- **검증**: 개수·범위·중복·보너스 중복·날짜 순서·추첨 간격·회차 연속성·미래 날짜·이력 감소를 검사하고, **실패하면 파일을 덮어쓰지 않고 종료 코드 1**. 바뀐 게 있을 때만 커밋
- **요청 최소화**: data.ny.gov 게임당 1회, FDJ 는 페이지+최신 아카이브 1개, 동행복권은 요청당 10회차·요청 간 1.2초(최초 전체 적재 126회),
  lotto.de 연도 목록 1회+새 회차당 1회, 카이샤 새 회차당 1회
- **출처·이용 조건**: FDJ·lotto.de·카이샤·대만은 공개 페이지가 쓰는 자료이며 재사용 조건은 확인하지 못했다(비공식 사본). lotto.de 는 문서화된 공개 API 가 아니어서 예고 없이 바뀔 수 있다
- **알림**: `.env`(커밋 안 됨)에 `TELEGRAM_BOT_TOKEN`·`TELEGRAM_CHAT_ID` 를 넣으면 실패 시 텔레그램, 없으면 표준 출력
- **라이선스**: 코드는 MIT. 데이터에는 별도 라이선스를 주장하지 않으며 각 출처의 조건을 따릅니다
- **상표**: 게임 이름은 각 운영사의 상표이며 게임을 가리키는 용도로만 씁니다. 로고는 쓰지 않으며 운영사와 관계가 없습니다

### 대만 연간 CSV 수동 적재

1. 연 1회 [대만 재정부 국고서 데이터셋 72921](https://data.gov.tw/dataset/72921)의 CSV를 내려받습니다. 이 CSV는 연도별 파일 목록이며 게시 주기는 비정기입니다. 각 게임의 `latestDate`가 속한 연도부터 빠진 연도의 `下載連結`을 확인합니다. 공개 파일을 받을 수 없으면 우회하거나 API를 재시도하지 않고 다음 공개를 기다립니다.
2. 연도별 자료에서 大樂透와 威力彩의 기본 게임 CSV만 고릅니다. 부가 추첨(大樂透加開獎項 등)은 제외합니다. 로컬 Node.js 세션에서 `src/sources/taiwan.mjs`의 `parseTwZip(buffer, game.taiwan)`을 쓰거나, 개별 CSV라면 열 순서를 확인한 뒤 `parseTwCsv(decodeTw(buffer))`로 읽습니다. `game`은 `src/games.mjs`의 `GAMES[id]`입니다.
3. 기존 회차와 겹치는 날짜의 `extra.period`(期別), 본번호 6개와 `bonus`(大樂透 특별번호, 威力彩 제2구역)를 대조합니다. 불일치나 누락이 있으면 저장을 보류합니다. 게임별로 새 회차만 모아 `src/update.mjs`의 `applyIncoming(game, draws, { dryRun: true })`으로 병합·검증합니다.
4. 검증 결과가 `ok: true`이면 `applyIncoming(game, draws)`로 저장합니다. `npm run rebuild`로 인덱스와 파생 파일을 다시 만들고 `npm test`와 `git diff -- data`로 기존 이력 보존, 마지막 추첨일, `paused` 상태를 확인합니다.
