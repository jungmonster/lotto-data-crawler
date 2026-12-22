// Reading and writing data/ files. / data/ 파일 읽기·쓰기.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAMES } from './games.mjs';
import { computeStats } from './stats.mjs';

export const DISCLAIMER =
  'Unofficial copy. Verify with official operators. Statistics are for fun; draws are independent and unpredictable.';

/**
 * JSON with one draw per line: small files and readable git diffs.
 * 회차 하나를 한 줄로 쓰는 JSON. 파일이 작고 git diff 가 읽기 쉽다.
 */
export function serializeDrawsFile(obj) {
  const { draws, ...head } = obj;
  const top = JSON.stringify(head, null, 2).slice(0, -2); // drop closing "\n}"
  const body = draws.map((d) => `    ${JSON.stringify(d)}`).join(',\n');
  return `${top},\n  "draws": [\n${body}\n  ]\n}\n`;
}

const isLeaf = (v) => v === null || typeof v !== 'object';

/**
 * Pretty JSON where objects/arrays holding only primitives stay on one line.
 * 원시값만 담은 객체·배열은 한 줄로 쓰는 들여쓰기 JSON.
 */
export function stringifyCompact(v, indent = '') {
  if (isLeaf(v)) return JSON.stringify(v);
  const vals = Array.isArray(v) ? v : Object.values(v);
  if (vals.every(isLeaf)) return JSON.stringify(v);
  const next = `${indent}  `;
  const items = Array.isArray(v)
    ? v.map((x) => `${next}${stringifyCompact(x, next)}`)
    : Object.entries(v).map(([k, x]) => `${next}${JSON.stringify(k)}: ${stringifyCompact(x, next)}`);
  const [open, close] = Array.isArray(v) ? ['[', ']'] : ['{', '}'];
  return `${open}\n${items.join(',\n')}\n${indent}${close}`;
}

const pretty = (o) => `${stringifyCompact(o)}\n`;

export function readJson(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
}

/** Write several files; all temp files first, then rename. / 임시 파일을 모두 쓴 뒤 한꺼번에 rename. */
function writeAll(files) {
  const staged = [];
  for (const [path, content] of files) {
    if (existsSync(path) && readFileSync(path, 'utf8') === content) continue;
    writeFileSync(`${path}.tmp`, content);
    staged.push(path);
  }
  for (const path of staged) renameSync(`${path}.tmp`, path);
  return staged;
}

export function loadDraws(dataDir, gameId) {
  return readJson(join(dataDir, gameId, 'draws.json'));
}

/**
 * Write draws.json, latest.json and stats.json for one game. `updatedAt`
 * only moves when the draw list actually changed, so unchanged runs make no diff.
 * 회차 목록이 실제로 바뀔 때만 updatedAt 이 바뀐다 → 변화 없는 실행은 diff 가 없다.
 */
export function writeGame(dataDir, game, draws, { previous, now = new Date().toISOString() }) {
  const unchanged = previous && JSON.stringify(previous.draws) === JSON.stringify(draws);
  const updatedAt = unchanged ? previous.updatedAt : now;
  const meta = { game: game.id, name: game.name, source: game.source, sourceUrl: game.sourceUrl, updatedAt };
  const dir = join(dataDir, game.id);
  mkdirSync(dir, { recursive: true });
  const written = writeAll([
    [join(dir, 'draws.json'), serializeDrawsFile({ ...meta, disclaimer: DISCLAIMER, draws })],
    [join(dir, 'latest.json'), pretty({ ...meta, draw: draws[draws.length - 1] })],
    [join(dir, 'stats.json'), pretty({ ...computeStats(game, draws), updatedAt })],
  ]);
  return { changed: !unchanged, written };
}

/** Rebuild data/index.json from the game folders on disk. / 디스크의 게임 폴더로 index.json 재생성. */
export function writeIndex(dataDir) {
  const games = [];
  for (const id of readdirSync(dataDir).sort()) {
    const file = loadDraws(dataDir, id);
    if (!file || !GAMES[id]) continue;
    const g = GAMES[id];
    const first = file.draws[0];
    const last = file.draws[file.draws.length - 1];
    games.push({
      id,
      name: g.name,
      operator: g.operator,
      source: g.source,
      sourceUrl: g.sourceUrl,
      ...(g.status ? { status: g.status } : {}),
      drawCount: file.draws.length,
      firstDate: first.date,
      latestDate: last.date,
      ...(g.hasRound ? { latestRound: last.round } : {}),
      updatedAt: file.updatedAt,
      files: { draws: `${id}/draws.json`, latest: `${id}/latest.json`, stats: `${id}/stats.json` },
    });
  }
  const updatedAt = games.map((g) => g.updatedAt).sort().pop() ?? null;
  return writeAll([[join(dataDir, 'index.json'), pretty({ updatedAt, disclaimer: DISCLAIMER, games })]]);
}
