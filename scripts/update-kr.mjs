#!/usr/bin/env node
// Korea Lotto 6/45 only. Run from a Korean IP (dhlottery may block foreign IPs).
// 한국 로또 6/45 전용. 동행복권이 해외 IP 를 막을 수 있어 한국 IP 머신에서 실행한다.
import { runUpdate } from '../src/update.mjs';
import { parseArgs } from './update.mjs';

const ok = await runUpdate(parseArgs(process.argv.slice(2), ['kr-lotto645']));
process.exit(ok ? 0 : 1);
