# lotto-data-crawler

Lottery draw results as plain JSON, refreshed automatically and committed to this repository.
Covered games: **Korea Lotto 6/45**, **US Powerball**, **US Mega Millions** and **EuroMillions**.
Read the files directly from GitHub or through the jsDelivr CDN.

> **Unofficial copy. Verify with official operators. Statistics are for fun; draws are independent and unpredictable.**

> 한국어 요약은 [아래](#한국어-요약)에 있습니다.

## Games and files

| game id | Game | Source | From |
|---|---|---|---|
| `kr-lotto645` | Lotto 6/45 (Korea) | dhlottery.co.kr | round 1 (2002-12-07) |
| `us-powerball` | Powerball | data.ny.gov `d6yy-54nr` | 2010-02-03 |
| `us-megamillions` | Mega Millions | data.ny.gov `5xaw-6ayf` | 2002-05-17 |
| `eu-euromillions` | EuroMillions | fdj.fr history archives | 2004-02-13 |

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

### `latest.json`

The same header fields plus `"draw": { ...the last element of draws... }`.

### `stats.json`

Computed **only over draws played under the current rules** (`rules.since`, see below).

| field | meaning |
|---|---|
| `rules` | `since` date, main and bonus `count`, `min`, `max` |
| `drawCount`, `firstDate`, `lastDate` (`firstRound`, `lastRound` for Korea) | the draws counted |
| `main[]`, `bonus[]` | one row per number: `n`, `all`, `last52`, `last100` (times drawn in all / last 52 / last 100 draws), `lastSeenDate`, `lastSeenRound` (Korea), `drawsSince` (0 = in the latest draw, `null` = never) |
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
| Powerball, Mega Millions, EuroMillions | GitHub Actions (`.github/workflows/update.yml`) | daily 10:30 and 16:30 UTC, plus manual `workflow_dispatch` |
| Korea Lotto 6/45 | a machine with a Korean IP (`scripts/run-local.sh`, launchd) | Saturday 21:30 KST, retry Sunday 09:00 KST |

| Actions cron (UTC) | KST | catches |
|---|---|---|
| `30 10 * * *` | 19:30 | Mega Millions of the previous night (data.ny.gov ~4–5 h after the 23:00 ET draw), EuroMillions of the previous evening |
| `30 16 * * *` | 01:30 (+1 day) | Powerball of the previous night (data.ny.gov ~10 h after the 22:59 ET draw), retry of everything |

Korea is not fetched from GitHub Actions because dhlottery.co.kr may block foreign IPs.

Each run: fetch → merge with existing data → validate → write. Validation checks the number count, ranges
(per rule era), duplicates, bonus/main clashes, strictly increasing dates, maximum gap between draws,
consecutive rounds (Korea, starting at 1), no future dates and that the history never shrinks.
**If validation fails nothing is written and the process exits with code 1.** A commit is made only when files changed.

Requests are kept small: data.ny.gov 1 request per game, FDJ the history page plus the newest archive
(all 6 archives only on the first load), dhlottery 10 rounds per request with 1.2 s between requests
(the first full load took 126 requests).

### Commands

Node.js 18.17+ with no dependencies (the ZIP reader uses `node:zlib`).

```sh
npm test                     # unit tests (offline fixtures)
node scripts/update.mjs      # US + EU   (--games id,id  --data-dir dir  --dry-run)
node scripts/update-kr.mjs   # Korea, from a Korean IP only
node scripts/rebuild.mjs     # regenerate latest/stats/index from draws.json, no network
```

### Local Korea job (macOS)

```sh
git clone https://github.com/jungmonster/lotto-data-crawler.git && cd lotto-data-crawler
cp .env.example .env         # optional: TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID for failure alerts
scripts/run-local.sh         # try once by hand (needs push access to the repository)

# install the schedule: replace /path/to/lotto-data-crawler with the clone path
sed "s#/path/to/lotto-data-crawler#$PWD#g" launchd/com.lotto-data-crawler.kr.plist \
  > ~/Library/LaunchAgents/com.lotto-data-crawler.kr.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.lotto-data-crawler.kr.plist
launchctl kickstart gui/$(id -u)/com.lotto-data-crawler.kr   # run now to test
tail -f /tmp/lotto-data-crawler.kr.log
# uninstall: launchctl bootout gui/$(id -u)/com.lotto-data-crawler.kr
```

`run-local.sh` refuses to run on a dirty working tree, then pulls, fetches new rounds, validates, commits and pushes.
If the push is rejected (Actions pushed first) it drops its commit, pulls and runs again (up to 3 times).
On failure it sends a Telegram message when `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` are set, otherwise it prints to stdout.
The Mac's time zone must be KST and the Mac must be awake (launchd runs a missed job when the Mac wakes up).

## Sources and terms

| source | notes |
|---|---|
| [data.ny.gov](https://data.ny.gov/) – New York State Gaming Commission, Powerball [`d6yy-54nr`](https://data.ny.gov/d/d6yy-54nr), Mega Millions [`5xaw-6ayf`](https://data.ny.gov/d/5xaw-6ayf) | Open NY data; free reuse under the data.ny.gov terms of use, attribution recommended. |
| [dhlottery.co.kr](https://www.dhlottery.co.kr/) – Donghaeng Lottery, Lotto 6/45 results | Publicly published results. Unofficial copy; terms of reuse not confirmed. |
| [fdj.fr](https://www.fdj.fr/jeux-de-tirage/euromillions-my-million/historique) – FDJ EuroMillions draw history archives | Publicly downloadable archives. Unofficial copy; terms of reuse not confirmed. |

This repository is an **unofficial copy** made for convenience. It may be late, incomplete or wrong.
**Always verify results with the official operator before relying on them** (in particular before claiming a prize).
Statistics are for entertainment only: every draw is independent and past results do not predict future ones.

## License

- **Code**: [MIT](LICENSE), © jungmonster.
- **Data** (`data/`): this project claims **no license or ownership** over the draw results. They remain subject
  to the terms of each source listed above. Please credit the original source when you reuse them.

## Trademarks

"Lotto 6/45", "Powerball", "Mega Millions", "EuroMillions" and related names are trademarks of their respective
operators. They are used here only to identify the games. No logos are used, and this project is not affiliated
with, endorsed by or sponsored by any lottery operator.

---

## 한국어 요약

복권 당첨 번호를 주기적으로 받아 JSON 으로 커밋하는 공개 데이터 저장소입니다. jsDelivr 로 바로 읽을 수 있습니다.

> **비공식 사본입니다. 공식 결과는 반드시 운영사에서 확인하세요. 통계는 재미용이며 추첨은 독립적이고 예측할 수 없습니다.**

- **게임**: 한국 로또 6/45(`kr-lotto645`, 1회부터), 미국 파워볼(`us-powerball`, 2010-02-03부터), 메가밀리언(`us-megamillions`, 2002-05-17부터), 유로밀리언(`eu-euromillions`, 2004-02-13부터)
- **파일**: `data/index.json`(게임 목록·최신 회차·갱신 시각), `data/<game>/draws.json`(전체 이력), `latest.json`(최근 1회), `stats.json`(번호별 출현 횟수 전체/최근 52회/최근 100회, 마지막 출현일·회차, 경과 회차, 홀짝 분포, 10단위 구간 분포)
- **번호 형식**: `numbers` 는 오름차순 본번호, `bonus` 는 보너스(로또)·파워볼·메가볼 숫자, 유로밀리언은 별 2개 배열
- **규칙 변경**: 검증은 추첨일 당시 규칙으로, 통계는 **현재 규칙 구간만** 씁니다(파워볼 2015-10-07~, 메가밀리언 2025-04-08~, 유로밀리언 2016-09-27~). 위 "Rule changes" 표 참고
- **갱신**: 미국·유럽은 GitHub Actions 가 매일 10:30·16:30 UTC(19:30·01:30 KST)에 실행. 한국은 해외 IP 차단 가능성 때문에 **한국 IP 머신**에서 `scripts/run-local.sh` 를 launchd 로 토 21:30·일 09:00(재시도) 실행
- **검증**: 개수·범위·중복·보너스 중복·날짜 순서·추첨 간격·회차 연속성·미래 날짜·이력 감소를 검사하고, **실패하면 파일을 덮어쓰지 않고 종료 코드 1**. 바뀐 게 있을 때만 커밋
- **요청 최소화**: data.ny.gov 게임당 1회, FDJ 는 페이지+최신 아카이브 1개, 동행복권은 요청당 10회차·요청 간 1.2초(최초 전체 적재 126회)
- **알림**: `.env`(커밋 안 됨)에 `TELEGRAM_BOT_TOKEN`·`TELEGRAM_CHAT_ID` 를 넣으면 실패 시 텔레그램, 없으면 표준 출력
- **라이선스**: 코드는 MIT. 데이터에는 별도 라이선스를 주장하지 않으며 각 출처의 조건을 따릅니다
- **상표**: 게임 이름은 각 운영사의 상표이며 게임을 가리키는 용도로만 씁니다. 로고는 쓰지 않으며 운영사와 관계가 없습니다
