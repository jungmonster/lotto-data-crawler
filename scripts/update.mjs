#!/usr/bin/env node
// Usage: node scripts/update.mjs [--games id,id] [--data-dir data] [--dry-run]
// Default games: US + EU (Korea runs locally via update-kr.mjs).
// 기본은 미국·유럽. 한국은 update-kr.mjs 로 로컬(한국 IP)에서 실행한다.
import { GLOBAL_GAMES } from '../src/games.mjs';
import { runUpdate } from '../src/update.mjs';

export function parseArgs(argv, defaults = GLOBAL_GAMES) {
  const opts = { games: defaults, dataDir: 'data', dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--games') opts.games = argv[++i].split(',').filter(Boolean);
    else if (a === '--data-dir') opts.dataDir = argv[++i];
    else if (a === '--dry-run') opts.dryRun = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  return opts;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const ok = await runUpdate(parseArgs(process.argv.slice(2)));
  process.exit(ok ? 0 : 1);
}
