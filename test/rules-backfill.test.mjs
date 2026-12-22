// Rule eras of the new games, games without a bonus, and the resumable backfill.
// 새 게임의 규칙 구간, 보너스 없는 게임, 재개형 초기 적재 테스트.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fetchAllResumable, loadCheckpoint } from '../src/backfill.mjs';
import { GAMES, GLOBAL_GAMES, LOCAL_GAMES, currentEra, eraFor } from '../src/games.mjs';
import { counter } from '../src/http.mjs';
import { computeStats } from '../src/stats.mjs';
import { validateDraws } from '../src/validate.mjs';
import { parseArgs } from '../scripts/update.mjs';

const TODAY = '2026-11-27';
const G = (id) => GAMES[id];
const v = (id, draws, opts = {}) => validateDraws(G(id), draws, { today: TODAY, ...opts }).join('\n');

test('games: only active games are scheduled, each exactly once / 갱신 중인 게임만 한 작업씩 배정', () => {
  const active = Object.keys(GAMES).filter((id) => GAMES[id].status !== 'paused');
  assert.deepEqual([...GLOBAL_GAMES, ...LOCAL_GAMES].sort(), active.sort());
  assert.ok(GLOBAL_GAMES.includes('fr-loto'));
  assert.deepEqual(parseArgs(['--games', 'local,fr-loto']).games, [...LOCAL_GAMES, 'fr-loto']);
});

test('fr-loto: 6/49 + complementary until 2008-10-04, then 5/49 + chance 1-10', () => {
  const old = eraFor(G('fr-loto'), '2008-10-04');
  assert.deepEqual([old.mainCount, old.mainMax, old.bonusMax, old.bonusFromMainPool], [6, 49, 49, true]);
  const now = eraFor(G('fr-loto'), '2008-10-06');
  assert.deepEqual([now.mainCount, now.mainMax, now.bonusMax, now.bonusFromMainPool], [5, 49, 10, false]);
  assert.equal(v('fr-loto', [{ date: '2008-10-04', numbers: [9, 12, 16, 25, 27, 36], bonus: 48 }]), '');
  assert.match(v('fr-loto', [{ date: '2008-10-04', numbers: [9, 12, 16, 25, 27, 36], bonus: 36 }]), /bonus duplicates/);
  assert.match(v('fr-loto', [{ date: '2008-10-06', numbers: [9, 12, 16, 25, 27, 36], bonus: 8 }]), /expected 5 numbers/);
  assert.match(v('fr-loto', [{ date: '2008-10-06', numbers: [9, 12, 16, 25, 27], bonus: 11 }]), /bonus 11 out of range 1-10/);
  // chance may equal a main number in the new era / 새 규칙에서 행운번호는 본번호와 같아도 된다
  assert.equal(v('fr-loto', [{ date: '2026-11-25', numbers: [1, 2, 3, 4, 5], bonus: 5 }]), '');
});

test('de-eurojackpot: Euro numbers 1-8, 1-10 (2014-10-10), 1-12 (2022-03-25)', () => {
  const e = G('de-eurojackpot');
  assert.deepEqual(['2012-03-23', '2014-10-03', '2014-10-10', '2022-03-18', '2022-03-25'].map((d) => eraFor(e, d).bonusMax), [8, 8, 10, 10, 12]);
  assert.match(v('de-eurojackpot', [{ date: '2014-10-03', numbers: [1, 2, 3, 4, 50], bonus: [1, 9] }]), /9 out of range 1-8/);
  assert.equal(v('de-eurojackpot', [{ date: '2022-03-25', numbers: [1, 2, 3, 4, 50], bonus: [11, 12] }]), '');
  assert.equal(eraFor(e, '2012-03-16'), null);
  // weekly -> twice weekly: the first gap of the new era may be weekly / 주 1회 → 주 2회 전환 지점
  const b = (date) => ({ date, numbers: [1, 2, 3, 4, 50], bonus: [1, 2] });
  assert.equal(v('de-eurojackpot', [b('2022-03-18'), b('2022-03-25'), b('2022-03-29')]), '');
  assert.match(v('de-eurojackpot', [b('2022-03-25'), b('2022-04-01')]), /gap of 7 days/);
});

test('no-bonus games (6aus49, Brazil): bonus must be absent, stats.bonus empty', () => {
  assert.equal(v('de-lotto6aus49', [{ date: '1955-10-09', numbers: [3, 12, 13, 16, 23, 41] }]), '');
  assert.match(v('de-lotto6aus49', [{ date: '1955-10-09', numbers: [3, 12, 13, 16, 23, 41], bonus: 7 }]), /unexpected bonus/);
  const s = computeStats(G('br-lotofacil'), [{ round: 1, date: '2003-09-29', numbers: [2, 3, 5, 6, 9, 10, 11, 13, 14, 16, 18, 20, 23, 24, 25] }]);
  assert.equal(s.rules.bonus, null);
  assert.deepEqual(s.bonus, []);
  assert.equal(s.main.length, 25);
  assert.deepEqual(s.ranges.buckets, ['1-10', '11-20', '21-25']);
});

test('br: rounds start at 1 and are consecutive; probe (partial) skips the start check', () => {
  const mega = (round, date) => ({ round, date, numbers: [4, 5, 30, 33, 41, 52] });
  assert.equal(v('br-megasena', [mega(1, '1996-03-11'), mega(2, '1996-03-18')]), '');
  assert.match(v('br-megasena', [mega(1, '1996-03-11'), mega(3, '1996-03-18')]), /not consecutive/);
  assert.match(v('br-megasena', [mega(5, '1996-03-11')]), /first round is 5/);
  assert.equal(v('br-megasena', [mega(5, '1996-03-11')], { partial: true }), '');
  assert.match(v('br-quina', [{ round: 1, date: '1994-03-13', numbers: [25, 45, 60, 76, 81] }]), /81 out of range 1-80/);
});

test('tw: 大樂透 special number from the same pool, 威力彩 second zone 1-8', () => {
  assert.equal(v('tw-lotto649', [{ date: '2007-01-02', numbers: [13, 21, 23, 27, 31, 49], bonus: 19 }]), '');
  assert.match(v('tw-lotto649', [{ date: '2007-01-02', numbers: [13, 21, 23, 27, 31, 49], bonus: 49 }]), /bonus duplicates/);
  assert.equal(v('tw-superlotto638', [{ date: '2008-01-24', numbers: [1, 7, 13, 22, 30, 38], bonus: 7 }]), '');
  assert.match(v('tw-superlotto638', [{ date: '2008-01-24', numbers: [1, 7, 13, 22, 30, 39], bonus: 9 }]), /39 out of range 1-38[\s\S]*bonus 9 out of range 1-8/);
  assert.equal(currentEra(G('tw-superlotto638')).mainCount, 6);
});

// ---- resumable backfill / 재개형 초기 적재 ----

function fakeSource({ keys, failOn = new Map() }) {
  const calls = [];
  return {
    calls,
    plan: async () => ({ keys, known: {} }),
    async fetchKey(k) {
      counter.requests++;
      calls.push(k);
      const left = failOn.get(k) ?? 0;
      if (left > 0) {
        failOn.set(k, left - 1);
        throw new Error(`boom ${k}`);
      }
      return { round: k, date: `2020-01-${String(k).padStart(2, '0')}`, numbers: [1, 2, 3, 4, 5, 6] };
    },
  };
}

const quiet = () => {};
const noSleep = async () => {};

test('backfill: stops after repeated failures, keeps the checkpoint, resumes without refetching', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'backfill-'));
  try {
    const path = join(dir, 'br-megasena.json');
    const game = G('br-megasena');
    const keys = [1, 2, 3, 4, 5, 6];
    const waits = [];
    const sleep = async (ms) => waits.push(ms);

    // key 4 fails 3 times; maxFailures 3 -> stop / 4번이 3번 연속 실패하면 멈춘다
    const s1 = fakeSource({ keys, failOn: new Map([[4, 3]]) });
    await assert.rejects(
      fetchAllResumable({ game, source: s1, path, delayMs: 1500, log: quiet, sleep, maxFailures: 3, saveEvery: 1 }),
      /3 failures in a row/,
    );
    const ck = loadCheckpoint(path, game.id);
    assert.deepEqual(Object.keys(ck.draws).map(Number), [1, 2, 3]);
    assert.deepEqual(s1.calls, [1, 2, 3, 4, 4, 4]);
    assert.ok(waits.filter((w) => w === 1500).length >= 4, 'polite delay before each request / 요청마다 지연');
    assert.ok(waits.includes(60000) && waits.includes(120000), 'growing backoff / 대기 증가');

    // rerun: continues at 4, 1-3 are not requested again / 재실행: 4부터, 1~3은 다시 받지 않는다
    const s2 = fakeSource({ keys: [999] }); // plan is not called again: keys come from the checkpoint
    const res = await fetchAllResumable({ game, source: s2, path, delayMs: 1500, log: quiet, sleep: noSleep });
    assert.deepEqual(s2.calls, [4, 5, 6]);
    assert.deepEqual(res.draws.map((d) => d.round), keys);
    assert.equal(res.requests, 6 + 3);
    assert.equal(JSON.parse(readFileSync(path, 'utf8')).keys.length, 6);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('backfill: a single failure is retried and the run goes on', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'backfill-'));
  try {
    const path = join(dir, 'br-quina.json');
    const s = fakeSource({ keys: [1, 2, 3], failOn: new Map([[2, 1]]) });
    const res = await fetchAllResumable({ game: G('br-quina'), source: s, path, delayMs: 1500, log: quiet, sleep: noSleep });
    assert.deepEqual(s.calls, [1, 2, 2, 3]);
    assert.equal(res.draws.length, 3);
    assert.ok(existsSync(path));
    assert.throws(() => loadCheckpoint(path, 'br-megasena'), /not for br-megasena/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- fixes after the first full backfill / 첫 전체 적재 후 수정 ----

test('br: several contests on one date are allowed (rounds still consecutive), other games are not', () => {
  const lf = (round, date) => ({ round, date, numbers: [1, 2, 4, 5, 7, 11, 12, 15, 17, 18, 21, 22, 23, 24, 25] });
  const ok = [lf(1, '2026-06-18'), lf(2, '2026-06-20'), lf(3, '2026-06-20'), lf(4, '2026-06-22')];
  assert.equal(v('br-lotofacil', ok), '');
  assert.match(v('br-lotofacil', [lf(1, '2026-06-20'), lf(2, '2026-06-18')]), /date not after/);
  assert.match(v('br-lotofacil', [lf(1, '2026-06-20'), lf(3, '2026-06-20')]), /not consecutive/);
  const kr = (round, date) => ({ round, date, numbers: [1, 2, 3, 4, 5, 6], bonus: 7 });
  assert.match(v('kr-lotto645', [kr(1, '2002-12-07'), kr(2, '2002-12-07')]), /date not after/);
});

test('br-quina: source typo of round 380 (1997-03-12 -> 1998-03-12) is corrected in merge', async () => {
  const { mergeDraws } = await import('../src/validate.mjs');
  const q = (round, date) => ({ round, date, numbers: [1, 7, 28, 48, 73] });
  const { draws, errors } = mergeDraws(G('br-quina'), [], [q(381, '1998-03-15'), q(380, '1997-03-12'), q(379, '1998-03-08')]);
  assert.deepEqual(errors, []);
  assert.deepEqual(draws.map((d) => [d.round, d.date]), [[379, '1998-03-08'], [380, '1998-03-12'], [381, '1998-03-15']]);
  assert.deepEqual(draws[1].extra, { sourceDate: '1997-03-12' });
  assert.equal(v('br-quina', draws, { partial: true }), '');
  // only when the source still says the wrong date / 출처가 고쳐지면 그대로 둔다
  assert.equal(mergeDraws(G('br-quina'), [], [q(380, '1998-03-12')]).draws[0].extra, undefined);
});

test('de-lotto6aus49: Wednesday "7 aus 38" (1982-04-28..1986-05-28) is excluded, 6aus49 kept', async () => {
  const { mergeDraws } = await import('../src/validate.mjs');
  const g = G('de-lotto6aus49');
  const d = (date, numbers) => ({ date, numbers });
  const incoming = [
    d('1982-04-24', [1, 2, 3, 4, 5, 49]), // Saturday 6aus49
    d('1982-04-28', [1, 12, 17, 18, 20, 21, 36]), // Wednesday 7 aus 38
    d('1986-05-28', [1, 2, 3, 4, 5, 6, 38]),
    d('1986-05-31', [1, 2, 3, 4, 5, 48]),
    d('1986-06-04', [7, 8, 9, 10, 11, 12]), // first Wednesday 6aus49 / 수요일 6aus49 첫 회
  ];
  const { draws, errors } = mergeDraws(g, [], incoming);
  assert.deepEqual(errors, []);
  assert.deepEqual(draws.map((x) => x.date), ['1982-04-24', '1986-05-31', '1986-06-04']);
  // a 7-number draw outside the window is still an error / 기간 밖 7개짜리는 여전히 오류
  const outside = mergeDraws(g, [], [d('1986-06-11', [1, 2, 3, 4, 5, 6, 7])]).draws;
  assert.match(v('de-lotto6aus49', outside), /expected 6 numbers/);
});
