// Resumable initial load for games that need one request per draw (lotto.de, Caixa).
// 회차마다 요청 1회가 필요한 게임(lotto.de, 카이샤)의 재개 가능한 초기 적재.
//
// 1. plan   : list every key (Caixa: rounds 1..newest, lotto.de: draw dates of every year)
// 2. fetch  : one request per key, `delayMs` apart; the checkpoint file is saved every few draws,
//             on failure and on SIGINT/SIGTERM, so a rerun continues where it stopped
// 3. finish : merge -> validate -> write data/<game>/ (the same path as the regular update)
// A failed key is retried with growing waits (1, 2, 4 ... 15 min); after `maxFailures` failures
// in a row the run stops, keeping the checkpoint. A rerun after a finished fetch only redoes step 3.
// 계획(키 목록) → 키마다 요청 1회(간격 delayMs, 체크포인트 저장) → 병합·검증·저장.
// 실패한 키는 대기 시간을 늘리며 재시도하고, 연속 maxFailures 회 실패하면 체크포인트를 남기고 멈춘다.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAMES } from './games.mjs';
import { counter, sleep as realSleep } from './http.mjs';
import { fetchCaixaRound } from './sources/caixa.mjs';
import { fetchDrawOn, fetchHistoryYear, firstYear } from './sources/lottode.mjs';
import { applyIncoming } from './update.mjs';
import { writeIndex } from './store.mjs';

export const CACHE_DIR = '.cache/backfill';

/** Built-in plan/fetch adapters per game. / 게임별 계획·수집 어댑터. */
export function sourceFor(game, { sleep = realSleep, today = new Date() } = {}) {
  if (game.caixa) {
    return {
      async plan() {
        const latest = await fetchCaixaRound(game.caixa);
        return { keys: Array.from({ length: latest.round }, (_, i) => i + 1), known: { [latest.round]: latest } };
      },
      fetchKey: (round) => fetchCaixaRound(game.caixa, round),
    };
  }
  if (game.id.startsWith('de-')) {
    return {
      async plan({ log }) {
        const keys = [];
        for (let y = firstYear(game.id); y <= today.getUTCFullYear(); y++) {
          if (y > firstYear(game.id)) await sleep(game.backfill.delayMs);
          keys.push(...(await fetchHistoryYear(game.id, y)));
          if (y % 10 === 0) log(`  ${game.id}: listed up to ${y} (${keys.length} dates)`);
        }
        // only days that are over (a listed day may still be drawing) / 끝난 날만 (당일은 추첨 중일 수 있다)
        const todayYmd = today.toISOString().slice(0, 10);
        return { keys: [...new Set(keys)].filter((d) => d < todayYmd).sort(), known: {} };
      },
      async fetchKey(date) {
        const draw = await fetchDrawOn(game.id, date);
        if (!draw) throw new Error(`no result for ${date} / 결과 없음`);
        return draw;
      },
    };
  }
  throw new Error(`${game.id} has no backfill source / 초기 적재 대상이 아니다`);
}

export const checkpointPath = (cacheDir, id) => join(cacheDir, `${id}.json`);

export function loadCheckpoint(path, id) {
  if (!existsSync(path)) return { game: id, version: 1, keys: null, draws: {}, requests: 0 };
  const ck = JSON.parse(readFileSync(path, 'utf8'));
  if (ck.game !== id || ck.version !== 1) throw new Error(`checkpoint ${path} is not for ${id} / 다른 게임의 체크포인트`);
  return ck;
}

export function saveCheckpoint(path, ck) {
  ck.updatedAt = new Date().toISOString();
  writeFileSync(`${path}.tmp`, JSON.stringify(ck));
  renameSync(`${path}.tmp`, path);
}

const fmtDuration = (ms) => {
  const m = Math.round(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m` : `${m}m`;
};

/** Refuse to run twice on the same game. / 같은 게임을 두 프로세스가 돌리지 않게 잠근다. */
function lock(path) {
  if (existsSync(path)) {
    const pid = Number(readFileSync(path, 'utf8'));
    let alive = false;
    try {
      process.kill(pid, 0);
      alive = true;
    } catch {
      // stale lock / 죽은 프로세스의 잠금
    }
    if (alive && pid !== process.pid) throw new Error(`already running (pid ${pid}) / 이미 실행 중: ${path}`);
  }
  writeFileSync(path, String(process.pid));
  return () => rmSync(path, { force: true });
}

/**
 * Fetch every key of one game into the checkpoint. Returns the draws when complete.
 * 한 게임의 모든 키를 체크포인트로 받는다. 다 받으면 회차 목록을 돌려준다.
 */
export async function fetchAllResumable({
  game,
  source,
  path,
  delayMs,
  log = console.log,
  sleep = realSleep,
  maxFailures = 6,
  saveEvery = 25,
  now = Date.now,
  backoffMs = (n) => Math.min(60000 * 2 ** (n - 1), 15 * 60000),
}) {
  const ck = loadCheckpoint(path, game.id);
  const id = game.id;
  const stopSignals = () => {
    saveCheckpoint(path, ck);
    log(`  ${id}: interrupted, checkpoint saved / 중단, 체크포인트 저장`);
    process.exit(130);
  };
  process.once('SIGINT', stopSignals);
  process.once('SIGTERM', stopSignals);
  try {
    if (!ck.keys) {
      const before = counter.requests;
      const { keys, known } = await source.plan({ log });
      ck.keys = keys;
      Object.assign(ck.draws, known);
      ck.requests += counter.requests - before;
      saveCheckpoint(path, ck);
      log(`  ${id}: planned ${keys.length} draws / 전체 ${keys.length}회`);
    }
    const todo = ck.keys.filter((k) => !(k in ck.draws));
    const total = ck.keys.length;
    log(`  ${id}: ${total - todo.length}/${total} already in checkpoint, ${todo.length} to fetch / 남은 ${todo.length}회`);
    const t0 = now();
    let done = 0;
    let failures = 0;
    for (let i = 0; i < todo.length; ) {
      const key = todo[i];
      await sleep(delayMs);
      const before = counter.requests;
      try {
        ck.draws[key] = await source.fetchKey(key);
        ck.requests += counter.requests - before;
        failures = 0;
        done++;
        i++;
      } catch (err) {
        ck.requests += counter.requests - before;
        failures++;
        saveCheckpoint(path, ck);
        if (failures >= maxFailures)
          throw new Error(`${id} ${key}: ${failures} failures in a row, stopped (rerun to resume) / 연속 실패로 중단: ${err.message}`);
        const wait = backoffMs(failures);
        log(`  ${id} ${key}: ${err.message}; retry ${failures}/${maxFailures - 1} in ${Math.round(wait / 1000)} s / 재시도`);
        await sleep(wait);
        continue;
      }
      if (done % saveEvery === 0 || i === todo.length) saveCheckpoint(path, ck);
      if (done % 100 === 0 || i === todo.length) {
        const have = total - todo.length + done;
        const left = ((now() - t0) / done) * (todo.length - done);
        log(`  ${id}: ${have}/${total} (${((have / total) * 100).toFixed(1)}%), ~${fmtDuration(left)} left, requests ${ck.requests}`);
      }
    }
    saveCheckpoint(path, ck);
    return { draws: ck.keys.map((k) => ck.draws[k]), requests: ck.requests };
  } finally {
    process.removeListener('SIGINT', stopSignals);
    process.removeListener('SIGTERM', stopSignals);
  }
}

/**
 * Backfill several games one after another. With `commit`, each finished game is committed
 * locally (data/<game> + data/index.json, never pushed).
 * 여러 게임을 차례로 적재한다. commit 이면 끝난 게임마다 로컬 커밋만 한다 (push 하지 않는다).
 * @returns {Promise<boolean>}
 */
export async function runBackfill({
  games,
  dataDir = 'data',
  cacheDir = CACHE_DIR,
  delayMs,
  commit = null,
  log = console.log,
}) {
  mkdirSync(cacheDir, { recursive: true });
  let ok = true;
  for (const id of games) {
    const game = GAMES[id];
    if (!game?.backfill) throw new Error(`${id} does not use backfill / 초기 적재 대상이 아니다`);
    const delay = Math.max(game.backfill.delayMs, delayMs ?? 0); // never faster than the game's minimum
    const path = checkpointPath(cacheDir, id);
    const unlock = lock(`${path}.lock`);
    try {
      log(`== ${id}: backfill, ${delay} ms between requests, checkpoint ${path}`);
      const { draws, requests } = await fetchAllResumable({ game, source: sourceFor(game), path, delayMs: delay, log });
      const res = applyIncoming(game, draws, { dataDir, log, reqs: requests });
      if (!res.ok) {
        ok = false;
        log(`  ${id}: validation failed; checkpoint kept, fix and rerun (no network needed) / 검증 실패, 체크포인트 유지`);
        continue;
      }
      writeIndex(dataDir);
      if (commit) commit(id, res.summary);
      rmSync(path, { force: true });
    } catch (err) {
      ok = false;
      log(`FAIL ${id}: ${err.message}`);
      log(`  resume / 재개: node scripts/backfill.mjs --games ${id}`);
    } finally {
      unlock();
    }
  }
  return ok;
}
