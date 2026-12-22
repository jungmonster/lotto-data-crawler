// Taiwan Lottery (台灣彩券) 大樂透 Lotto 6/49 and 威力彩 Super Lotto 638.
// 대만 台灣彩券 수집기.
//   yearly archive : https://api.taiwanlottery.com/TLCAPIWeB/Lottery/ResultDownload?year=YYYY
//                    -> {content:{path:'https://cdn.../LottoResult/YYYY.zip'}}; one CSV per game inside
//                       (the 2007 ZIP has Big5 file names, later ones UTF-8)
//   monthly results: .../Lottery/{Lotto649Result|SuperLotto638Result}?period&month=YYYY-MM&pageNum=1&pageSize=50
// Yearly ZIPs lag (the current year's ZIP may stop a month or more back); monthly JSON fills the rest.
// 연도 ZIP 은 늦게 갱신되므로(올해 ZIP 은 한 달 이상 늦을 수 있다) 최근분은 월별 JSON 으로 채운다.
import { BROWSER_UA, fetchWithRetry, sleep } from '../http.mjs';
import { readZip } from '../zip.mjs';

export const API = 'https://api.taiwanlottery.com/TLCAPIWeB/Lottery';
const HEADERS = { 'User-Agent': BROWSER_UA, Accept: 'application/json' };
const DELAY_MS = 1000;

const asc = (a, b) => a - b;

export const downloadUrl = (year) => `${API}/ResultDownload?year=${year}`;
export const monthUrl = (tw, ym) => `${API}/${tw.api}?period&month=${ym}&pageNum=1&pageSize=50`;

/** Decode CSV bytes: UTF-8, else Big5. / CSV 는 UTF-8, 아니면 Big5. */
export function decodeTw(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('big5').decode(buf);
  }
}

/** Draw from 6 main numbers + 1 bonus (special number / second zone), period in extra. */
function makeDraw(date, numbers, bonus, period) {
  if (numbers.length !== 6 || numbers.some((n) => !Number.isInteger(n)) || !Number.isInteger(bonus))
    throw new Error(`Taiwan ${date}: bad numbers ${numbers} + ${bonus}`);
  return { date, numbers: [...numbers].sort(asc), bonus, extra: { period } };
}

/**
 * Parse one game CSV from a yearly archive. Columns: 遊戲名稱,期別,開獎日期,...,獎號1..獎號6,特別號|第二區.
 * 연도 아카이브의 게임 CSV 하나를 읽는다. 獎號1 부터 6개가 본번호, 그다음 열이 특별번호/2구역.
 */
export function parseTwCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const header = lines[0].split(',').map((h) => h.trim());
  const iPeriod = header.indexOf('期別');
  const iDate = header.indexOf('開獎日期');
  const iFirst = header.indexOf('獎號1');
  if (iPeriod < 0 || iDate < 0 || iFirst < 0) throw new Error(`Taiwan CSV: unexpected header ${lines[0]}`);
  return lines.slice(1).map((line) => {
    const f = line.split(',').map((x) => x.trim());
    // "2026/01/02", some years "2024/12/3" / 일부 연도는 0 채움이 없다
    const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(f[iDate]);
    if (!m) throw new Error(`Taiwan CSV: bad date ${f[iDate]}`);
    const date = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
    const nums = f.slice(iFirst, iFirst + 6).map(Number);
    return makeDraw(date, nums, Number(f[iFirst + 6]), Number(f[iPeriod]));
  });
}

/**
 * Pick the game's CSV in a yearly ZIP (大樂透 but not 大樂透加開獎項, or 威力彩) and parse it.
 * 연도 ZIP 에서 게임 CSV 를 골라 읽는다 (大樂透加開獎項 같은 가산 상품 파일은 제외).
 */
export function parseTwZip(buf, tw) {
  const entries = readZip(buf).filter((e) => {
    const base = e.name.split('/').pop();
    return base.endsWith('.csv') && base.startsWith(`${tw.csv}_`);
  });
  if (entries.length !== 1)
    throw new Error(`Taiwan ZIP: expected one ${tw.csv} CSV, got ${entries.map((e) => e.name).join(', ') || 'none'}`);
  return parseTwCsv(decodeTw(entries[0].data));
}

/** Monthly JSON -> draws (empty when the month has no data). / 월별 JSON 을 회차로 (자료 없으면 빈 배열). */
export function parseTwMonth(json, tw) {
  if (json?.rtCode === 9999 && json.content == null) return []; // 尚無此資料 (no data yet)
  const list = json?.content?.[tw.list];
  if (json?.rtCode !== 0 || !Array.isArray(list)) throw new Error('Unexpected Taiwan Lottery response / 예상과 다른 응답');
  return list.map((x) => {
    const n = x.drawNumberSize.map(Number);
    if (n.length !== 7) throw new Error(`Taiwan ${x.lotteryDate}: expected 7 numbers, got ${n}`);
    return makeDraw(String(x.lotteryDate).slice(0, 10), n.slice(0, 6), n[6], Number(x.period));
  });
}

// One download per year per process, shared by both games. / 연도 ZIP 은 두 게임이 함께 쓰도록 한 번만 받는다.
const zipCache = new Map();
async function yearZip(year, log) {
  if (!zipCache.has(year)) {
    const meta = await fetchWithRetry(downloadUrl(year), { headers: HEADERS });
    const path = meta?.content?.path;
    if (meta?.rtCode !== 0 || !path) throw new Error(`Taiwan: no archive for ${year} (${meta?.rtMsg ?? '?'})`);
    await sleep(DELAY_MS);
    log(`  tw: archive ${year}`);
    zipCache.set(year, await fetchWithRetry(path, { as: 'buffer', headers: { 'User-Agent': BROWSER_UA } }));
  }
  return zipCache.get(year);
}

const ymOf = (date) => date.slice(0, 7);
function monthsFrom(ym, until) {
  const out = [];
  let [y, m] = ym.split('-').map(Number);
  for (;;) {
    const cur = `${y}-${String(m).padStart(2, '0')}`;
    if (cur > until) break;
    out.push(cur);
    if (++m > 12) [y, m] = [y + 1, 1];
  }
  return out;
}

async function fetchMonths(tw, fromYm, untilYm, log) {
  const out = [];
  for (const ym of monthsFrom(fromYm, untilYm)) {
    await sleep(DELAY_MS);
    const draws = parseTwMonth(await fetchWithRetry(monthUrl(tw, ym), { headers: HEADERS }), tw);
    log(`  tw: ${tw.api} ${ym} (${draws.length})`);
    out.push(...draws);
  }
  return out;
}

/**
 * Initial load (no `lastDate`): every yearly ZIP from tw.firstYear, then monthly JSON from the last
 * archived month. Incremental: monthly JSON from the month of `lastDate` (1-2 requests).
 * 처음이면 연도 ZIP 전부 + 마지막 보관 월부터 월별 JSON, 이후에는 마지막 날짜의 달부터 월별 JSON 만 받는다.
 */
export async function fetchTaiwan(game, lastDate, { log = () => {}, today = new Date() } = {}) {
  if (game.status === 'paused') return [];
  const tw = game.taiwan;
  const nowYm = today.toISOString().slice(0, 7);
  const out = [];
  let from = lastDate;
  if (!from) {
    for (let y = tw.firstYear; y <= today.getUTCFullYear(); y++) {
      let buf;
      try {
        buf = await yearZip(y, log);
      } catch (err) {
        if (y === today.getUTCFullYear()) break; // this year's ZIP may not exist yet / 올해 ZIP 은 아직 없을 수 있다
        throw err;
      }
      out.push(...parseTwZip(buf, tw));
      await sleep(DELAY_MS);
    }
    if (!out.length) throw new Error('Taiwan: no archive data / 아카이브 자료 없음');
    from = out.map((d) => d.date).sort().pop();
  }
  out.push(...(await fetchMonths(tw, ymOf(from), nowYm, log)));
  return out;
}

/** Current and previous month (probe). / 이번 달과 지난달 (probe 용). */
export async function fetchTaiwanRecent(game, { today = new Date() } = {}) {
  if (game.status === 'paused') return [];
  const prev = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  return fetchMonths(game.taiwan, prev, today.toISOString().slice(0, 7), () => {});
}
