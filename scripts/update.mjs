#!/usr/bin/env node
// Usage: node scripts/update.mjs [--games id,id] [--data-dir data] [--dry-run] [--probe]
// Default games: the GitHub Actions set (US, EuroMillions, France). The rest runs locally via update-local.mjs.
//   --dry-run  fetch, merge and validate, but write nothing / 받고 검증만, 쓰지 않음
//   --probe    fetch only a few recent draws, validate them, compare with data on disk, write nothing
//              (to test a source from another network, e.g. GitHub Actions) / 최근 회차만 받아 검증 (다른 망에서 시험용)
// 기본은 Actions 대상(미국·유럽·프랑스). 나머지는 update-local.mjs 로 로컬(한국 IP)에서 실행한다.
import { GLOBAL_GAMES, LOCAL_GAMES } from '../src/games.mjs';
import { runUpdate } from '../src/update.mjs';

export function parseArgs(argv, defaults = GLOBAL_GAMES) {
  const opts = { games: defaults, dataDir: 'data', dryRun: false, probe: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    // "local" / "global" expand to the game lists / 목록 이름으로도 줄 수 있다
    if (a === '--games')
      opts.games = argv[++i]
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean)
        .flatMap((g) => (g === 'local' ? LOCAL_GAMES : g === 'global' ? GLOBAL_GAMES : [g]));
    else if (a === '--data-dir') opts.dataDir = argv[++i];
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--probe') opts.probe = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  return opts;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const ok = await runUpdate(parseArgs(process.argv.slice(2)));
  process.exit(ok ? 0 : 1);
}
