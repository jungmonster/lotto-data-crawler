import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../src/games.mjs';
import { isOverdue } from '../src/update.mjs';

const kst = (s) => Date.parse(`${s}+09:00`);
const kr = GAMES['kr-lotto645'];

test('Korea: a source outage before the Saturday draw is not overdue / 토요일 추첨 전 출처 장애는 알리지 않음', () => {
  assert.equal(isOverdue(kr, '2026-11-21', kst('2026-11-28T10:00:00')), false);
});
test('Korea: after the Saturday 22:30 run the new draw is due / 토 22:30 이후엔 새 회차가 있어야 함', () => {
  assert.equal(isOverdue(kr, '2026-11-21', kst('2026-11-28T22:30:00')), true);
  assert.equal(isOverdue(kr, '2026-11-21', kst('2026-11-29T10:00:00')), true);
});
test('missing data is overdue / 데이터가 없으면 알림', () => {
  assert.equal(isOverdue(kr, undefined, Date.now()), true);
});
