// lotto.de (Germany) internal statistics JSON for LOTTO 6aus49 and Eurojackpot.
// lotto.de 내부 통계 JSON 수집기 (로또 6aus49·유로잭팟).
//   draw dates of a year : /api/stats/<entity>/history/<ms in that year>  -> {days:[{date:'YYYY-MM-DD'}]}
//   one draw             : 6aus49  /entities.lotto/draws/<ms>  (array: Wednesday had draws A and B until 2013)
//                          Eurojackpot /entities.eurojackpot/draw/<ms>  (object, {} when there is no draw)
//   newest draw          : /<entity>/last
// drawDate is midnight Europe/Berlin as epoch ms. / drawDate 는 베를린 자정의 epoch ms 다.
import { BROWSER_UA, fetchWithRetry, sleep } from '../http.mjs';

export const BASE = 'https://www.lotto.de/api/stats';
const HEADERS = { 'User-Agent': BROWSER_UA, Accept: 'application/json' };
export const DELAY_MS = 1000; // >= 1 s between requests / 요청 사이 1초 이상

const API = {
  'de-lotto6aus49': { entity: 'entities.lotto', draw: 'draws', firstYear: 1955 },
  'de-eurojackpot': { entity: 'entities.eurojackpot', draw: 'draw', firstYear: 2012 },
};

const pad = (n) => String(n).padStart(2, '0');
const asc = (a, b) => a - b;

let berlinFmt;
try {
  berlinFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
} catch {
  berlinFmt = null; // Node built without time zone data / 시간대 데이터가 없는 Node
}

/** "YYYY-MM-DD HH:MM" in Berlin, or null without Intl time zones. / 베를린 현지 시각 문자열. */
function berlinParts(ms) {
  if (!berlinFmt) return null;
  const p = Object.fromEntries(berlinFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

/**
 * Epoch ms -> Berlin calendar date. Uses Intl (handles DST and historic rules); without it,
 * shifts by 12 h, which is correct for any time between Berlin midnight and 10:00.
 * epoch ms 를 베를린 날짜로. Intl 로 서머타임·과거 규칙을 처리하고, 없으면 12시간을 더해
 * UTC 날짜를 쓴다 (베를린 자정~10시 사이 값이면 언제나 맞다).
 */
export function berlinDate(ms, { intl = true } = {}) {
  const p = intl ? berlinParts(ms) : null;
  if (p) return p.slice(0, 10);
  return new Date(ms + 12 * 3600000).toISOString().slice(0, 10);
}

/**
 * Berlin UTC offset in hours at local midnight of `ymd` by the EU rules in force since 1996
 * (CEST from the last Sunday of March to the last Sunday of October; both switches happen after midnight).
 * Used only when Intl has no time zone data; older dates may be off by an hour.
 * 1996년 이후 EU 규칙(3월 마지막 일요일~10월 마지막 일요일 CEST)에 따른 베를린 자정의 UTC 오프셋.
 * Intl 시간대 데이터가 없을 때만 쓰며, 그 이전 날짜는 1시간 틀릴 수 있다.
 */
export function euBerlinOffsetHours(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  const lastSunday = (month) => {
    const end = new Date(Date.UTC(y, month, 0)); // last day of `month` (1-12) / 그 달 말일
    return end.getUTCDate() - end.getUTCDay();
  };
  const md = m * 100 + d;
  return md > 300 + lastSunday(3) && md <= 1000 + lastSunday(10) ? 2 : 1;
}

/**
 * Berlin midnight of `ymd` as epoch ms (what the API uses as drawDate).
 * `ymd` 의 베를린 자정 epoch ms (API 의 drawDate 와 같은 값).
 */
export function berlinMidnightMs(ymd, { intl = true } = {}) {
  const [y, m, d] = ymd.split('-').map(Number);
  const utcMidnight = Date.UTC(y, m - 1, d);
  if (intl && berlinFmt) {
    for (const offH of [1, 2, 0, 3]) {
      const t = utcMidnight - offH * 3600000;
      if (berlinParts(t) === `${ymd} 00:00`) return t;
    }
  }
  return utcMidnight - euBerlinOffsetHours(ymd) * 3600000;
}

export const historyUrl = (gameId, year) =>
  `${BASE}/${API[gameId].entity}/history/${Date.UTC(year, 11, 31, 12)}`;
export const drawUrl = (gameId, ymd) => `${BASE}/${API[gameId].entity}/${API[gameId].draw}/${berlinMidnightMs(ymd)}`;
export const lastUrl = (gameId) => `${BASE}/${API[gameId].entity}/last`;

/** history response -> draw dates, oldest first. / 연도별 추첨일 목록(오래된 순). */
export function parseHistory(json) {
  if (!Array.isArray(json?.days)) throw new Error('Unexpected lotto.de history response / 예상과 다른 응답');
  return json.days.map((d) => d.date).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
}

const isDrawB = (x) => / B$/i.test(String(x?.gameType?.name ?? '').trim());
const mainNumbers = (x, type) =>
  (x.drawNumbersCollection ?? [])
    .filter((n) => type === undefined || n.drawNumberType === type)
    .map((n) => Number(n.drawNumber))
    .sort(asc);

/**
 * 6aus49 `draws` array -> draw. Wednesday "B" draws (until 2013) go to extra.secondDraw.
 * Superzahl (from 1991) and Zusatzzahl (until 2013) go to extra; there is no bonus.
 * 6aus49 배열을 회차로. 수요일 B 추첨은 extra.secondDraw, 슈퍼넘버·추가번호는 extra 에 넣는다.
 */
export function parseLottoDraws(json, expectDate) {
  const list = Array.isArray(json) ? json : [];
  const a = list.filter((x) => !isDrawB(x));
  const b = list.filter(isDrawB);
  if (a.length !== 1) throw new Error(`lotto.de 6aus49 ${expectDate ?? ''}: expected one main draw, got ${a.length}`);
  const x = a[0];
  const draw = { date: berlinDate(x.drawDate), numbers: mainNumbers(x) };
  if (expectDate && draw.date !== expectDate)
    throw new Error(`lotto.de date mismatch ${draw.date} != ${expectDate} / 날짜 불일치`);
  const extra = {};
  if (x.superNumber != null) extra.superNumber = Number(x.superNumber);
  if (x.extraNumber != null && Number(x.extraNumber) > 0) extra.zusatzzahl = Number(x.extraNumber);
  if (b.length) {
    const sd = { numbers: mainNumbers(b[0]) };
    if (b[0].extraNumber != null && Number(b[0].extraNumber) > 0) sd.zusatzzahl = Number(b[0].extraNumber);
    extra.secondDraw = sd;
  }
  if (Object.keys(extra).length) draw.extra = extra;
  return draw;
}

/** Eurojackpot `draw` object -> draw (5 numbers + 2 Euro numbers). / 유로잭팟 객체를 회차로. */
export function parseEurojackpotDraw(json, expectDate) {
  if (!json || !Array.isArray(json.drawNumbersCollection))
    throw new Error(`lotto.de Eurojackpot ${expectDate ?? ''}: no draw / 추첨 없음`);
  const draw = { date: berlinDate(json.drawDate), numbers: mainNumbers(json, 0), bonus: mainNumbers(json, 1) };
  if (expectDate && draw.date !== expectDate)
    throw new Error(`lotto.de date mismatch ${draw.date} != ${expectDate} / 날짜 불일치`);
  return draw;
}

export const parseDraw = (gameId, json, expectDate) =>
  gameId === 'de-lotto6aus49' ? parseLottoDraws(json, expectDate) : parseEurojackpotDraw(json, expectDate);

export async function fetchHistoryYear(gameId, year) {
  return parseHistory(await fetchWithRetry(historyUrl(gameId, year), { headers: HEADERS }));
}

const isEmpty = (json) => json == null || (Array.isArray(json) ? !json.length : !Object.keys(json).length);

/** One draw by date; null when lotto.de has no result for that day (yet). / 결과가 (아직) 없으면 null. */
export async function fetchDrawOn(gameId, ymd) {
  const json = await fetchWithRetry(drawUrl(gameId, ymd), { headers: HEADERS });
  return isEmpty(json) ? null : parseDraw(gameId, json, ymd);
}

export const firstYear = (gameId) => API[gameId].firstYear;

/**
 * Draws after the last known date: history of the needed years, then one request per new draw.
 * Usually 1 history request + 1-2 draws. The initial load runs through scripts/backfill.mjs.
 * 마지막 날짜 이후 회차: 필요한 연도의 추첨일 목록 → 새 회차마다 1회 요청 (보통 2~3회).
 */
export async function fetchLottoDeSince(gameId, lastDate, { log = () => {}, today = new Date() } = {}) {
  const out = [];
  try {
    const dates = [];
    for (let y = Number(lastDate.slice(0, 4)); y <= today.getUTCFullYear(); y++) {
      if (y > Number(lastDate.slice(0, 4))) await sleep(DELAY_MS);
      dates.push(...(await fetchHistoryYear(gameId, y)).filter((d) => d > lastDate));
    }
    for (const d of dates) {
      await sleep(DELAY_MS);
      const draw = await fetchDrawOn(gameId, d);
      if (!draw) {
        // listed but no numbers yet (draw still running) / 목록엔 있으나 아직 결과 없음
        log(`  de: ${gameId} ${d} has no result yet / 아직 결과 없음`);
        break;
      }
      out.push(draw);
      log(`  de: ${gameId} ${d}`);
    }
  } catch (err) {
    if (!out.length) throw err;
    out.partialError = err; // keep what we got / 받은 것은 남긴다
  }
  return out;
}

/** Newest draw only (probe). / 최신 회차만 (probe 용). */
export async function fetchLottoDeRecent(gameId) {
  const json = await fetchWithRetry(lastUrl(gameId), { headers: HEADERS });
  return [parseDraw(gameId, gameId === 'de-lotto6aus49' && !Array.isArray(json) ? [json] : json)];
}
