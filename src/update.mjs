// Update runner: fetch -> merge -> validate -> write. / 갱신 실행기: 수집 → 병합 → 검증 → 저장.
import { mkdirSync } from 'node:fs';
import { GAMES } from './games.mjs';
import { counter } from './http.mjs';
import { fetchKrSince } from './sources/dhlottery.mjs';
import { fetchFdj } from './sources/fdj.mjs';
import { fetchNyGov } from './sources/nygov.mjs';
import { loadDraws, writeGame, writeIndex } from './store.mjs';
import { mergeDraws, validateDraws } from './validate.mjs';

async function fetchIncoming(id, existing, log) {
  if (id === 'kr-lotto645') {
    const last = existing.length ? existing[existing.length - 1].round : 0;
    return fetchKrSince(last, { log });
  }
  if (id === 'eu-euromillions') return fetchFdj({ incremental: existing.length > 0, log });
  return fetchNyGov(id);
}

/** @returns {Promise<boolean>} true when every game succeeded / 모든 게임 성공 시 true */
export async function runUpdate({ games, dataDir = 'data', dryRun = false, log = console.log }) {
  mkdirSync(dataDir, { recursive: true });
  let ok = true;
  for (const id of games) {
    const game = GAMES[id];
    if (!game) throw new Error(`Unknown game: ${id}`);
    const before = counter.requests;
    try {
      const previous = loadDraws(dataDir, id);
      const existing = previous?.draws ?? [];
      const incoming = await fetchIncoming(id, existing, log);
      const { draws, errors: mergeErrors, warnings } = mergeDraws(game, existing, incoming);
      const errors = [...mergeErrors, ...validateDraws(game, draws, { previousCount: existing.length })];
      for (const w of warnings) log(`  ${id} warning: ${w}`);
      const reqs = counter.requests - before;
      if (errors.length) {
        ok = false;
        log(`FAIL ${id}: ${errors.length} validation error(s), files left untouched / 검증 실패, 파일 유지 (requests: ${reqs})`);
        for (const e of errors.slice(0, 20)) log(`  - ${e}`);
        continue;
      }
      if (incoming.partialError) {
        ok = false;
        log(`FAIL ${id}: stopped early, saving partial data / 중간에 실패, 받은 만큼 저장: ${incoming.partialError.message}`);
      }
      const last = draws[draws.length - 1];
      const summary = `${draws.length} draws ${draws[0].date}..${last.date}${game.hasRound ? ` (round ${last.round})` : ''}, +${draws.length - existing.length} new, requests: ${reqs}`;
      if (dryRun) {
        log(`DRY ${id}: ${summary}`);
        continue;
      }
      const { changed } = writeGame(dataDir, game, draws, { previous });
      log(`OK ${id}: ${summary}${changed ? '' : ' (no change / 변화 없음)'}`);
    } catch (err) {
      ok = false;
      log(`FAIL ${id}: ${err.message} (requests: ${counter.requests - before})`);
    }
  }
  if (!dryRun) writeIndex(dataDir);
  log(`total requests / 총 요청: ${counter.requests}`);
  return ok;
}
