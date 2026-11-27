#!/usr/bin/env node
// Regenerate latest.json, stats.json and index.json from existing draws.json (no network).
// 네트워크 없이 기존 draws.json 으로 파생 파일을 다시 만든다 (통계 코드 변경 후 사용).
import { GAMES } from '../src/games.mjs';
import { loadDraws, writeGame, writeIndex } from '../src/store.mjs';
import { validateDraws } from '../src/validate.mjs';

const dataDir = process.argv[2] ?? 'data';
let ok = true;
for (const game of Object.values(GAMES)) {
  const file = loadDraws(dataDir, game.id);
  if (!file) continue;
  const errors = validateDraws(game, file.draws);
  if (errors.length) {
    ok = false;
    console.log(`FAIL ${game.id}: ${errors.slice(0, 5).join('; ')}`);
    continue;
  }
  const { written } = writeGame(dataDir, game, file.draws, { previous: file });
  console.log(`${game.id}: ${written.length} file(s) rewritten`);
}
writeIndex(dataDir);
process.exit(ok ? 0 : 1);
