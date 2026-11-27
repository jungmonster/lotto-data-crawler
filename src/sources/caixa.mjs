// Caixa (Brazil) results API for Mega-Sena, Lotofácil and Quina. One request per round.
// 카이샤(브라질) 결과 API 수집기 (메가세나·로토파실·퀴나). 회차마다 요청 1회.
//   newest : https://servicebus2.caixa.gov.br/portaldeloterias/api/<game>
//   round N: https://servicebus2.caixa.gov.br/portaldeloterias/api/<game>/<N>
import { BROWSER_UA, fetchWithRetry, sleep } from '../http.mjs';

export const BASE = 'https://servicebus2.caixa.gov.br/portaldeloterias/api';
const HEADERS = { 'User-Agent': BROWSER_UA, Accept: 'application/json' };
export const DELAY_MS = 1500; // >= 1.5 s between requests / 요청 사이 1.5초 이상

export const caixaUrl = (slug, round) => `${BASE}/${slug}${round ? `/${round}` : ''}`;

/** "26/11/2026" -> "2026-11-26" */
export function parseBrDate(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s).trim());
  if (!m) throw new Error(`Unknown Caixa date: ${s}`);
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/**
 * API result -> draw. `listaDezenas` are the numbers (sorted here); Quina's
 * `listaDezenasSegundoSorteio` (special second draws) is ignored. Prize tier 1 goes to extra.
 * API 결과를 회차로. 퀴나의 두 번째 추첨 번호는 쓰지 않는다. 1등(faixa 1) 정보는 extra.
 */
export function parseCaixa(json) {
  if (!json || !Number.isInteger(json.numero) || !Array.isArray(json.listaDezenas))
    throw new Error('Unexpected Caixa response (blocked? 차단 의심)');
  const draw = {
    round: json.numero,
    date: parseBrDate(json.dataApuracao),
    numbers: json.listaDezenas.map(Number).sort((a, b) => a - b),
  };
  const tier1 = (json.listaRateioPremio ?? []).find((r) => r.faixa === 1);
  if (tier1) {
    draw.extra = {
      firstPrizeWinners: Number(tier1.numeroDeGanhadores),
      firstPrizeAmountBRL: Number(tier1.valorPremio), // per winner / 당첨자 1인당
    };
  }
  return draw;
}

export async function fetchCaixaRound(slug, round) {
  return parseCaixa(await fetchWithRetry(caixaUrl(slug, round), { headers: HEADERS }));
}

/**
 * Rounds after `lastRound`: the newest result first, then each missing round in between.
 * Usually 1-2 requests. The initial load runs through scripts/backfill.mjs.
 * 마지막 회차 이후: 최신 결과를 받고 그 사이 빠진 회차를 하나씩 받는다 (보통 1~2회).
 */
export async function fetchCaixaSince(slug, lastRound, { log = () => {} } = {}) {
  const latest = await fetchCaixaRound(slug);
  const out = latest.round > lastRound ? [latest] : [];
  try {
    for (let r = lastRound + 1; r < latest.round; r++) {
      await sleep(DELAY_MS);
      out.push(await fetchCaixaRound(slug, r));
      log(`  br: ${slug} round ${r}`);
    }
  } catch (err) {
    // keep the consecutive rounds we got / 연속으로 받은 회차만 남긴다
    out.shift();
    if (!out.length) throw err;
    out.partialError = err;
  }
  return out;
}

/** Newest 3 rounds (probe). / 최신 3회차 (probe 용). */
export async function fetchCaixaRecent(slug) {
  const latest = await fetchCaixaRound(slug);
  const out = [latest];
  for (let r = latest.round - 1; r >= Math.max(1, latest.round - 2); r--) {
    await sleep(DELAY_MS);
    out.unshift(await fetchCaixaRound(slug, r));
  }
  return out;
}
