// Validation, merge, stats and output tests. / 검증·병합·통계·출력 테스트.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { GAMES, eraFor } from '../src/games.mjs';
import { computeStats, rangeBuckets } from '../src/stats.mjs';
import { serializeDrawsFile, stringifyCompact, writeGame, writeIndex } from '../src/store.mjs';
import { mergeDraws, validateDraws } from '../src/validate.mjs';

const KR = GAMES['kr-lotto645'];
const PB = GAMES['us-powerball'];
const EU = GAMES['eu-euromillions'];
const TODAY = '2026-11-27';

const kr = (round, date, numbers, bonus) => ({ round, date, numbers, bonus });
const krDraws = () => [
  kr(1, '2002-12-07', [1, 2, 3, 4, 5, 6], 7),
  kr(2, '2002-12-14', [1, 3, 5, 7, 9, 45], 2),
  kr(3, '2002-12-21', [2, 4, 11, 21, 31, 41], 1),
];

test('validate: good data passes', () => {
  assert.deepEqual(validateDraws(KR, krDraws(), { today: TODAY }), []);
});

test('validate: count, range, duplicate, bonus clash', () => {
  const bad = krDraws();
  bad[0].numbers = [1, 2, 3, 4, 5]; // 5 numbers
  bad[1].numbers = [1, 3, 5, 7, 9, 46]; // out of range
  bad[2].numbers = [2, 2, 11, 21, 31, 41]; // duplicate
  bad[2].bonus = 11; // equals a main number
  const errors = validateDraws(KR, bad, { today: TODAY }).join('\n');
  assert.match(errors, /expected 6 numbers/);
  assert.match(errors, /46 out of range 1-45/);
  assert.match(errors, /not strictly ascending/);
  assert.match(errors, /bonus duplicates/);
});

test('validate: round continuity, date order, gaps, future, shrink', () => {
  const skip = krDraws();
  skip[2].round = 4;
  assert.match(validateDraws(KR, skip, { today: TODAY }).join(), /not consecutive/);

  const order = krDraws();
  order[2].date = '2002-12-14';
  assert.match(validateDraws(KR, order, { today: TODAY }).join(), /date not after/);

  const gap = krDraws();
  gap[2].date = '2002-12-28';
  assert.match(validateDraws(KR, gap, { today: TODAY }).join(), /gap of 14 days/);

  const future = [kr(1, '2027-01-02', [1, 2, 3, 4, 5, 6], 7)];
  assert.match(validateDraws(KR, future, { today: TODAY }).join(), /future/);

  assert.match(validateDraws(KR, krDraws(), { today: TODAY, previousCount: 10 }).join(), /shrank/);
  assert.match(validateDraws(KR, krDraws().slice(1), { today: TODAY }).join(), /first round is 2/);
});

test('validate: rule eras (Powerball 2015 change)', () => {
  assert.equal(eraFor(PB, '2015-10-03').mainMax, 59);
  assert.equal(eraFor(PB, '2015-10-07').mainMax, 69);
  const old = [{ date: '2015-10-03', numbers: [1, 2, 3, 4, 69], bonus: 1 }];
  assert.match(validateDraws(PB, old, { today: TODAY }).join(), /69 out of range 1-59/);
  const now = [{ date: '2015-10-07', numbers: [1, 2, 3, 4, 69], bonus: 27 }];
  assert.match(validateDraws(PB, now, { today: TODAY }).join(), /bonus 27 out of range 1-26/);
});

test('validate: EuroMillions star arrays', () => {
  const ok = [{ date: '2016-09-27', numbers: [1, 2, 3, 4, 50], bonus: [1, 12] }];
  assert.deepEqual(validateDraws(EU, ok, { today: TODAY }), []);
  const bad = [{ date: '2016-09-23', numbers: [1, 2, 3, 4, 50], bonus: [12, 12] }];
  const errors = validateDraws(EU, bad, { today: TODAY }).join();
  assert.match(errors, /12 out of range 1-11/);
  assert.match(errors, /not strictly ascending/);
});

test('merge: dedupes, sorts, flags conflicts and corrections', () => {
  const existing = krDraws().slice(0, 2);
  const incoming = [krDraws()[2], krDraws()[1]];
  const r = mergeDraws(KR, existing, incoming);
  assert.deepEqual(r.draws.map((d) => d.round), [1, 2, 3]);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);

  const changed = { ...krDraws()[1], bonus: 8 };
  assert.deepEqual(mergeDraws(KR, existing, [changed]).warnings, ['changed upstream: r2']);

  const dup = mergeDraws(EU, [], [
    { date: '2020-01-03', numbers: [1, 2, 3, 4, 5], bonus: [1, 2] },
    { date: '2020-01-03', numbers: [1, 2, 3, 4, 6], bonus: [1, 2] },
  ]);
  assert.match(dup.errors.join(), /conflicting duplicate/);
});

test('stats: counts, windows, last seen, odd/even, ranges', () => {
  const s = computeStats(KR, krDraws());
  assert.equal(s.drawCount, 3);
  assert.equal(s.main.length, 45);
  const n1 = s.main[0];
  assert.deepEqual(n1, { n: 1, all: 2, last52: 2, last100: 2, lastSeenDate: '2002-12-14', lastSeenRound: 2, drawsSince: 1 });
  const n41 = s.main[40];
  assert.equal(n41.drawsSince, 0);
  assert.equal(s.main[43].lastSeenDate, null); // 44 never drawn / 44 는 안 나왔다
  assert.equal(s.main[43].drawsSince, null);
  assert.equal(s.bonus[6].all, 1); // bonus 7 once
  // odd counts per draw: [1,3,5]=3, [1,3,5,7,9,45]=6, [2,4,11,21,31,41]=4
  assert.deepEqual(s.oddEven.all, { 3: 1, 4: 1, 6: 1 });
  assert.deepEqual(s.ranges.buckets, ['1-10', '11-20', '21-30', '31-40', '41-45']);
  assert.deepEqual(s.ranges.all, [13, 1, 1, 1, 2]);
  assert.equal(s.ranges.all.reduce((a, b) => a + b), 18);
});

test('stats: only the current era is counted', () => {
  const draws = [
    { date: '2015-10-03', numbers: [1, 2, 3, 4, 59], bonus: 35 },
    { date: '2015-10-07', numbers: [1, 2, 3, 4, 69], bonus: 26 },
  ];
  const s = computeStats(PB, draws);
  assert.equal(s.drawCount, 1);
  assert.equal(s.rules.since, '2015-10-07');
  assert.equal(s.main.length, 69);
  assert.equal(s.bonus.length, 26);
  assert.equal(s.main[0].all, 1);
});

test('stats: windows use the most recent draws', () => {
  const draws = [];
  for (let i = 0; i < 120; i++) {
    const d = new Date(Date.UTC(2020, 0, 1) + i * 7 * 86400000).toISOString().slice(0, 10);
    draws.push({ round: i + 1, date: d, numbers: i < 60 ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12], bonus: 45 });
  }
  const s = computeStats(KR, draws);
  assert.deepEqual([s.main[0].all, s.main[0].last52, s.main[0].last100], [60, 0, 40]);
  assert.deepEqual([s.main[6].all, s.main[6].last52, s.main[6].last100], [60, 52, 60]);
  assert.equal(s.main[0].drawsSince, 60);
});

test('rangeBuckets', () => {
  assert.deepEqual(rangeBuckets(26), [[1, 10], [11, 20], [21, 26]]);
});

test('store: files round-trip and updatedAt only moves on change', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lotto-'));
  try {
    const draws = krDraws();
    writeGame(dir, KR, draws, { previous: null, now: '2026-01-01T00:00:00.000Z' });
    const file = JSON.parse(readFileSync(join(dir, KR.id, 'draws.json'), 'utf8'));
    assert.deepEqual(file.draws, draws);
    assert.equal(file.updatedAt, '2026-01-01T00:00:00.000Z');

    const again = writeGame(dir, KR, draws, { previous: file, now: '2026-02-02T00:00:00.000Z' });
    assert.equal(again.changed, false);
    assert.deepEqual(again.written, []); // nothing rewritten / 다시 쓴 파일 없음

    const more = [...draws, kr(4, '2002-12-28', [1, 2, 3, 4, 5, 6], 9)];
    writeGame(dir, KR, more, { previous: file, now: '2026-03-03T00:00:00.000Z' });
    const latest = JSON.parse(readFileSync(join(dir, KR.id, 'latest.json'), 'utf8'));
    assert.equal(latest.draw.round, 4);
    assert.equal(latest.updatedAt, '2026-03-03T00:00:00.000Z');

    writeIndex(dir);
    const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
    assert.equal(index.games[0].id, 'kr-lotto645');
    assert.equal(index.games[0].latestRound, 4);
    assert.equal(index.games[0].drawCount, 4);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('store: serializers produce valid JSON', () => {
  const obj = { a: 1, draws: [{ x: [1, 2] }, { x: [3] }] };
  assert.deepEqual(JSON.parse(serializeDrawsFile(obj)), obj);
  const nested = { a: { b: [{ c: [1] }], d: {} }, e: [] };
  assert.deepEqual(JSON.parse(stringifyCompact(nested)), nested);
});
