// publish.sh / purge-jsdelivr.sh tests: a pushed data change purges exactly the changed files plus index.json on jsDelivr.
// 푸시한 데이터 변경만 jsDelivr 캐시를 비우는지 확인한다(PURGE_DRY_RUN 으로 실제 요청 없이).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const purge = join(root, 'scripts/purge-jsdelivr.sh');
const base = 'https://purge.jsdelivr.net/gh/jungmonster/lotto-data-crawler@main/';

test('purge-jsdelivr.sh: data JSON only, index.json always, no duplicates / 데이터 JSON만, index.json 항상, 중복 없음', () => {
  const out = execFileSync(purge, ['data/kr-lotto645/draws.json', 'README.md', 'data/kr-lotto645/draws.json', 'data/index.json'], { env: { ...process.env, PURGE_DRY_RUN: '1' }, encoding: 'utf8' });
  assert.deepEqual(out.trim().split('\n'), [`${base}data/kr-lotto645/draws.json`, `${base}data/index.json`]);
});

test('publish.sh: after a successful push, purges the changed files / 푸시 성공 뒤 바뀐 파일을 퍼지', () => {
  const dir = mkdtempSync(join(tmpdir(), 'publish-'));
  try {
    const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' });
    const remote = join(dir, 'remote.git'), work = join(dir, 'work');
    git(dir, 'init', '--quiet', '--bare', '--initial-branch=main', remote);
    git(dir, 'clone', '--quiet', remote, work);
    git(work, 'config', 'user.email', 'test@example.com'); git(work, 'config', 'user.name', 'test');
    mkdirSync(join(work, 'scripts')); mkdirSync(join(work, 'data/us-powerball'), { recursive: true });
    for (const name of ['publish.sh', 'purge-jsdelivr.sh']) cpSync(join(root, 'scripts', name), join(work, 'scripts', name));
    writeFileSync(join(work, 'data/index.json'), '{}\n'); writeFileSync(join(work, 'data/us-powerball/latest.json'), '{"a":1}\n');
    git(work, 'add', '.'); git(work, 'commit', '--quiet', '-m', 'init'); git(work, 'push', '--quiet', 'origin', 'HEAD:main');
    const out = execFileSync(join(work, 'scripts/publish.sh'), ['data: test', 'sh', '-c', 'echo \'{"a":2}\' > data/us-powerball/latest.json'],
      { cwd: work, env: { ...process.env, PURGE_DRY_RUN: '1' }, encoding: 'utf8' });
    assert.match(out, /Pushed/u);
    assert.deepEqual(out.trim().split('\n').filter((line) => line.startsWith('https://')), [`${base}data/us-powerball/latest.json`, `${base}data/index.json`]);
    // no data change → no push, no purge / 변화 없으면 퍼지도 없다
    const none = execFileSync(join(work, 'scripts/publish.sh'), ['data: none', 'true'], { cwd: work, env: { ...process.env, PURGE_DRY_RUN: '1' }, encoding: 'utf8' });
    assert.doesNotMatch(none, /purge\.jsdelivr/u);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
