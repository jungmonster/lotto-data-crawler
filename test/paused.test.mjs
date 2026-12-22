import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { GAMES } from '../src/games.mjs';
import { fetchTaiwan, fetchTaiwanRecent } from '../src/sources/taiwan.mjs';
import { readJson, writeGame, writeIndex } from '../src/store.mjs';
import { runUpdate } from '../src/update.mjs';

const games = ['tw-lotto649', 'tw-superlotto638'];

test('paused Taiwan games skip explicit updates and probes without requests', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'lotto-paused-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected network request'));
  for (const id of games) {
    assert.deepEqual(await fetchTaiwan(GAMES[id], null), []);
    assert.deepEqual(await fetchTaiwanRecent(GAMES[id]), []);
  }
  for (const mode of [{}, { dryRun: true }, { probe: true }]) {
    const logs = [];
    assert.equal(await runUpdate({ games, dataDir, ...mode, log: (line) => logs.push(line) }), true);
    for (const id of games) assert.ok(logs.some((line) => line.startsWith(`SKIP ${id}: paused`)));
    assert.doesNotMatch(logs.join('\n'), /FAIL|WARN/);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('index rebuild keeps paused games, their stored dates and official results links', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lotto-index-'));
  try {
    const draw = { date: '2025-01-02', numbers: [1, 2, 3, 4, 5, 6], bonus: 7 };
    for (const id of games) writeGame(dir, GAMES[id], [draw], {});
    writeIndex(dir);
    const index = readJson(join(dir, 'index.json'));
    assert.deepEqual(index.games.map((g) => g.id), games);
    for (const game of index.games) {
      assert.equal(game.status, 'paused');
      assert.equal(game.latestDate, draw.date);
      const page = game.id === 'tw-lotto649' ? 'lotto649' : 'super_lotto638';
      assert.equal(game.sourceUrl, `https://www.taiwanlottery.com/lotto/result/${page}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
