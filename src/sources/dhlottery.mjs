// dhlottery.co.kr (Korea Lotto 6/45) client. Run only from a Korean IP.
// 동행복권 로또 6/45 수집기. 해외 IP 는 막힐 수 있어 한국 IP 에서만 실행한다.
import { BROWSER_UA, fetchWithRetry, sleep } from '../http.mjs';

const ENDPOINT = 'https://www.dhlottery.co.kr/lt645/selectPstLt645InfoNew.do';
const HEADERS = {
  'User-Agent': BROWSER_UA,
  Referer: 'https://www.dhlottery.co.kr/lt645/result',
  'X-Requested-With': 'XMLHttpRequest',
  Accept: 'application/json, text/javascript, */*; q=0.01',
};
const PAGE = 10; // the API returns at most 10 rounds per call / 한 번에 최대 10회차
const DELAY_MS = 1200; // >= 1 s between requests / 요청 사이 1초 이상 대기

const ymd = (s) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;

/** API item -> draw. / API 항목을 회차 객체로. */
export function parseKrItem(it) {
  const numbers = [it.tm1WnNo, it.tm2WnNo, it.tm3WnNo, it.tm4WnNo, it.tm5WnNo, it.tm6WnNo]
    .map(Number)
    .sort((a, b) => a - b);
  const draw = { round: Number(it.ltEpsd), date: ymd(String(it.ltRflYmd)), numbers, bonus: Number(it.bnsWnNo) };
  const extra = {};
  if (it.rnk1WnNope != null) extra.firstPrizeWinners = Number(it.rnk1WnNope);
  if (it.rnk1WnAmt != null) extra.firstPrizeAmountKRW = Number(it.rnk1WnAmt);
  if (Object.keys(extra).length) draw.extra = extra;
  return draw;
}

export function parseKrResponse(json) {
  const list = json?.data?.list;
  if (!Array.isArray(list)) throw new Error('Unexpected dhlottery response (blocked? 차단 의심)');
  return list.map(parseKrItem);
}

async function call(params) {
  const url = `${ENDPOINT}?${new URLSearchParams(params)}`;
  return parseKrResponse(await fetchWithRetry(url, { headers: HEADERS }));
}

/**
 * Fetch rounds newer than the last known round, 10 per request.
 * `srchDir=latest&srchCursorLtEpsd=N` returns rounds N+1..N+10 (newest first).
 * 마지막으로 가진 회차 이후를 10개씩 받는다. 처음이면 1~10회차부터 시작.
 */
export async function fetchKrSince(lastRound, { log = () => {} } = {}) {
  const out = [];
  try {
    await fetchPages(out, lastRound, log);
  } catch (err) {
    if (!out.length) throw err;
    // keep what we already got so a retry does not re-download it
    // 이미 받은 회차는 남겨서 재시도 때 다시 받지 않게 한다
    out.partialError = err;
  }
  return out;
}

async function fetchPages(out, lastRound, log) {
  let cursor = lastRound;
  let first = true;
  if (!cursor) {
    // srchDir=center around round 3 returns rounds 1-10. / center=3 이면 1~10회차
    const page = await call({ srchDir: 'center', srchLtEpsd: '3' });
    out.push(...page);
    cursor = Math.max(0, ...page.map((d) => d.round));
    first = false;
    if (page.length < PAGE) return;
  }
  for (;;) {
    if (!first) await sleep(DELAY_MS);
    first = false;
    const page = await call({ srchDir: 'latest', srchCursorLtEpsd: String(cursor) });
    const newer = page.filter((d) => d.round > cursor);
    out.push(...newer);
    if (newer.length) log(`  kr: rounds ${Math.min(...newer.map((d) => d.round))}-${Math.max(...newer.map((d) => d.round))}`);
    if (newer.length < PAGE) break;
    cursor = Math.max(...newer.map((d) => d.round));
  }
}
