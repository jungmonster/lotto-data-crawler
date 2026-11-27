#!/usr/bin/env node
// Games updated by the local job in Korea (scripts/run-local.sh): Korea Lotto (dhlottery may block
// foreign IPs) plus Germany, Brazil and Taiwan (not yet verified from GitHub's US runners).
// Games without data yet (lotto.de, Caixa) are skipped until scripts/backfill.mjs has loaded them.
// 한국 로컬 작업 대상: 한국 로또(해외 IP 차단 가능성)와 독일·브라질·대만(미국 러너 동작 미확인).
// 아직 데이터가 없는 게임(lotto.de, 카이샤)은 backfill.mjs 로 적재하기 전까지 건너뛴다.
// Usage: node scripts/update-local.mjs [--games id,id] [--data-dir data] [--dry-run] [--probe]
import { LOCAL_GAMES } from '../src/games.mjs';
import { runUpdate } from '../src/update.mjs';
import { parseArgs } from './update.mjs';

const ok = await runUpdate(parseArgs(process.argv.slice(2), LOCAL_GAMES));
process.exit(ok ? 0 : 1);
