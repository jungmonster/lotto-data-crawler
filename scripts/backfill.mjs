#!/usr/bin/env node
// Resumable initial load (lotto.de, Caixa). Safe to stop (Ctrl-C) and rerun: it continues from the checkpoint.
// 재개 가능한 초기 적재. 중간에 멈춰도(Ctrl-C) 다시 실행하면 체크포인트부터 이어 받는다.
//
// Usage: node scripts/backfill.mjs --games id,id [--data-dir data] [--cache-dir .cache/backfill]
//                                  [--delay-ms N] [--commit]
//   --delay-ms  slower than the game's minimum only (lotto.de 1000 ms, Caixa 1500 ms) / 최소 간격보다 느리게만
//   --commit    commit each finished game locally (data/<game> + data/index.json); never pushes
//               끝난 게임마다 로컬 커밋 (push 는 하지 않는다)
// Background example / 백그라운드 예:
//   nohup node scripts/backfill.mjs --games br-megasena,br-lotofacil,br-quina --commit > logs/backfill-br.log 2>&1 &
import { execFileSync } from 'node:child_process';
import { runBackfill } from '../src/backfill.mjs';

const opts = { games: [], dataDir: 'data', cacheDir: undefined, delayMs: undefined, commit: null };
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--games') opts.games = argv[++i].split(',').filter(Boolean);
  else if (a === '--data-dir') opts.dataDir = argv[++i];
  else if (a === '--cache-dir') opts.cacheDir = argv[++i];
  else if (a === '--delay-ms') opts.delayMs = Number(argv[++i]);
  else if (a === '--commit') opts.commit = true;
  else throw new Error(`Unknown argument: ${a}`);
}
if (!opts.games.length) throw new Error('--games is required / --games 가 필요하다');

if (opts.commit) {
  // Local commit only, author from the local git config. / 로컬 커밋만, 작성자는 로컬 git 설정.
  opts.commit = (id, summary) => {
    const paths = [`${opts.dataDir}/${id}`, `${opts.dataDir}/index.json`];
    const msg = [`data: initial load of ${id} / ${id} 초기 적재`, summary];
    if (process.env.BACKFILL_COMMIT_TRAILER) msg.push(process.env.BACKFILL_COMMIT_TRAILER);
    execFileSync('git', ['add', '--', ...paths], { stdio: 'inherit' });
    execFileSync('git', ['commit', '--quiet', ...msg.flatMap((m) => ['-m', m]), '--', ...paths], { stdio: 'inherit' });
    console.log(`  ${id}: committed locally (not pushed) / 로컬 커밋 완료(푸시 안 함)`);
  };
}

const ok = await runBackfill(opts);
process.exit(ok ? 0 : 1);
