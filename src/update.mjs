// Update runner: fetch -> merge -> validate -> write. / 갱신 실행기: 수집 → 병합 → 검증 → 저장.
import { mkdirSync } from 'node:fs';
import { GAMES } from './games.mjs';
import { counter } from './http.mjs';
import { fetchCaixaRecent, fetchCaixaSince } from './sources/caixa.mjs';
import { fetchKrSince } from './sources/dhlottery.mjs';
import { fetchFdj } from './sources/fdj.mjs';
import { fetchLottoDeRecent, fetchLottoDeSince } from './sources/lottode.mjs';
import { fetchNyGov } from './sources/nygov.mjs';
import { fetchTaiwan, fetchTaiwanRecent } from './sources/taiwan.mjs';
import { loadDraws, writeGame, writeIndex } from './store.mjs';
import { applyCorrections, mergeDraws, validateDraws } from './validate.mjs';

const lastOf = (existing) => existing[existing.length - 1];

async function fetchIncoming(game, existing, log) {
  const id = game.id;
  if (id === 'kr-lotto645') return fetchKrSince(existing.length ? lastOf(existing).round : 0, { log });
  if (id === 'eu-euromillions' || id === 'fr-loto') return fetchFdj({ gameId: id, incremental: existing.length > 0, log });
  if (id.startsWith('de-')) return fetchLottoDeSince(id, lastOf(existing).date, { log });
  if (game.caixa) return fetchCaixaSince(game.caixa, lastOf(existing).round, { log });
  if (game.taiwan) return fetchTaiwan(game, existing.length ? lastOf(existing).date : null, { log });
  return fetchNyGov(id);
}

/** A few recent draws, independent of the data on disk (probe). / 디스크 데이터와 무관한 최근 회차 (probe). */
async function fetchRecent(game, existing, log) {
  const id = game.id;
  // 5 rounds before the last one on disk: 1-2 requests / 디스크 마지막 회차 5개 전부터 (요청 1~2회)
  if (id === 'kr-lotto645') return fetchKrSince(Math.max(0, (lastOf(existing)?.round ?? 0) - 5), { log });
  if (id === 'eu-euromillions' || id === 'fr-loto') return fetchFdj({ gameId: id, incremental: true, log });
  if (id.startsWith('de-')) return fetchLottoDeRecent(id);
  if (game.caixa) return fetchCaixaRecent(game.caixa);
  if (game.taiwan) return fetchTaiwanRecent(game);
  return fetchNyGov(id);
}

/**
 * Merge `incoming` into the game's files, validate, and write unless dryRun.
 * Shared by the regular update and the resumable backfill.
 * 새 회차를 합쳐 검증하고 (dryRun 이 아니면) 쓴다. 일반 갱신과 재개형 초기 적재가 함께 쓴다.
 * @returns {{ok: boolean, summary?: string, changed?: boolean}}
 */
export function applyIncoming(game, incoming, { dataDir = 'data', dryRun = false, log = console.log, reqs = 0 } = {}) {
  const id = game.id;
  const previous = loadDraws(dataDir, id);
  const existing = previous?.draws ?? [];
  const { draws, errors: mergeErrors, warnings } = mergeDraws(game, existing, incoming);
  const dropped = incoming.length - applyCorrections(game, incoming).length;
  if (dropped) log(`  ${id}: ${dropped} draw(s) of another game excluded / 다른 게임 추첨 ${dropped}건 제외`);
  const errors = [...mergeErrors, ...validateDraws(game, draws, { previousCount: existing.length })];
  for (const w of warnings) log(`  ${id} warning: ${w}`);
  if (errors.length) {
    log(`FAIL ${id}: ${errors.length} validation error(s), files left untouched / 검증 실패, 파일 유지 (requests: ${reqs})`);
    for (const e of errors.slice(0, 20)) log(`  - ${e}`);
    return { ok: false };
  }
  let ok = true;
  if (incoming.partialError) {
    ok = false;
    log(`FAIL ${id}: stopped early, saving partial data / 중간에 실패, 받은 만큼 저장: ${incoming.partialError.message}`);
  }
  const last = lastOf(draws);
  const summary = `${draws.length} draws ${draws[0].date}..${last.date}${game.hasRound ? ` (round ${last.round})` : ''}, +${draws.length - existing.length} new, requests: ${reqs}`;
  if (dryRun) {
    log(`DRY ${id}: ${summary}`);
    return { ok, summary };
  }
  const { changed } = writeGame(dataDir, game, draws, { previous });
  log(`OK ${id}: ${summary}${changed ? '' : ' (no change / 변화 없음)'}`);
  return { ok, summary, changed };
}

/**
 * Probe one game: fetch a recent sample, validate it on its own (no write) and compare it with the
 * data on disk when present. Used from Actions to test whether a source works from a US runner.
 * 최근 일부만 받아 단독 검증하고(쓰지 않음) 디스크 데이터가 있으면 겹치는 회차를 비교한다.
 */
async function probeGame(game, { dataDir, log }) {
  const existing = loadDraws(dataDir, game.id)?.draws ?? [];
  const draws = await fetchRecent(game, existing, log);
  const merged = mergeDraws(game, [], draws);
  const errors = [...merged.errors, ...validateDraws(game, merged.draws, { partial: true })];
  // rounds when the game has them (several contests can share a date) / 회차가 있으면 회차로 비교
  const key = (d) => (game.hasRound ? `r${d.round}` : d.date);
  const onDisk = new Map(existing.map((d) => [key(d), JSON.stringify(d)]));
  const overlap = merged.draws.filter((d) => onDisk.has(key(d)));
  for (const d of overlap)
    if (onDisk.get(key(d)) !== JSON.stringify(d)) errors.push(`${key(d)}: differs from data on disk / 디스크 데이터와 다름`);
  const last = lastOf(merged.draws);
  const info = `${merged.draws.length} draws, latest ${last?.date}${last?.round ? ` (round ${last.round})` : ''}, ${overlap.length} compared with disk / 디스크와 비교`;
  return { errors, info };
}

/**
 * True when a new draw should already exist: more than the current era's maxGapDays + graceDays
 * since the latest stored draw date (UTC midnight). Missing data counts as overdue.
 * 마지막 회차 날짜(UTC 자정)로부터 현재 구간의 maxGapDays + graceDays 를 넘겼으면 새 회차가 있어야 할 때다.
 */
export function isOverdue(game, latestDate, nowMs, graceDays = 0.5) {
  if (!latestDate) return true;
  // alertAfterDays: 평소 추첨 간격 기준 알림 기한. 없으면 검증용 maxGapDays 를 쓴다
  const gap = game.alertAfterDays ?? game.eras.at(-1).maxGapDays;
  return (nowMs - Date.parse(`${latestDate}T00:00:00Z`)) / 86_400_000 > gap + graceDays;
}

/** @returns {Promise<boolean>} true when every game succeeded / 모든 게임 성공 시 true */
export async function runUpdate({ games, dataDir = 'data', dryRun = false, probe = false, log = console.log, now = Date.now }) {
  mkdirSync(dataDir, { recursive: true });
  let ok = true;
  for (const id of games) {
    const game = GAMES[id];
    if (!game) throw new Error(`Unknown game: ${id}`);
    if (game.status === 'paused') {
      log(`SKIP ${id}: paused / 갱신 중단`);
      continue;
    }
    const before = counter.requests;
    try {
      if (probe) {
        const { errors, info } = await probeGame(game, { dataDir, log });
        const reqs = counter.requests - before;
        if (errors.length) {
          ok = false;
          log(`PROBE FAIL ${id}: ${info}, requests: ${reqs}`);
          for (const e of errors.slice(0, 20)) log(`  - ${e}`);
        } else log(`PROBE OK ${id}: ${info}, requests: ${reqs}`);
        continue;
      }
      const existing = loadDraws(dataDir, id)?.draws ?? [];
      if (!existing.length && game.backfill) {
        // thousands of requests: done once by the resumable backfill, not by the scheduled job
        // 요청이 수천 회라 정기 작업이 아니라 재개형 초기 적재(backfill)로 한 번만 받는다
        log(`SKIP ${id}: no data yet, run: node scripts/backfill.mjs --games ${id} / 초기 적재 전`);
        continue;
      }
      const incoming = await fetchIncoming(game, existing, log);
      const res = applyIncoming(game, incoming, { dataDir, dryRun, log, reqs: counter.requests - before });
      if (!res.ok) ok = false;
    } catch (err) {
      const latest = loadDraws(dataDir, id)?.draws?.at(-1)?.date;
      if (!probe && !isOverdue(game, latest, now())) {
        // the source is down but no new draw is due yet: retry next run without alerting
        // 출처가 응답하지 않지만 아직 새 회차가 나올 때가 아니다: 알리지 않고 다음 실행에서 다시 받는다
        log(`WARN ${id}: ${err.message}; latest ${latest}, not due yet, retry next run / 아직 새 회차 전, 다음 실행에서 재시도 (requests: ${counter.requests - before})`);
        continue;
      }
      ok = false;
      log(`FAIL ${id}: ${err.message} (requests: ${counter.requests - before})`);
    }
  }
  if (!dryRun && !probe) writeIndex(dataDir);
  log(`total requests / 총 요청: ${counter.requests}`);
  return ok;
}
