// Parser tests on fixed offline samples. / 고정 오프라인 샘플로 파서 테스트.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseKrResponse } from '../src/sources/dhlottery.mjs';
import { decodeText, extractArchiveLinks, parseFdjCsv, parseFdjDate, parseFdjZip } from '../src/sources/fdj.mjs';
import { parseMegaMillionsRow, parsePowerballRow } from '../src/sources/nygov.mjs';
import { readZip } from '../src/zip.mjs';

const fx = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
const fxJson = (name) => JSON.parse(fx(name).toString('utf8'));

test('kr: parses dhlottery list items', () => {
  const draws = parseKrResponse(fxJson('kr-response.json'));
  assert.equal(draws.length, 3);
  assert.deepEqual(draws[0], {
    round: 1204,
    date: '2025-12-27',
    numbers: [8, 16, 28, 30, 31, 44],
    bonus: 27,
    extra: { firstPrizeWinners: 18, firstPrizeAmountKRW: 1661007688 },
  });
});

test('kr: rejects a blocked / unexpected response', () => {
  assert.throws(() => parseKrResponse({ resultCode: 'E', data: null }), /blocked/);
});

test('ny: powerball with multiplier and double play', () => {
  const rows = fxJson('ny-powerball.json').map(parsePowerballRow);
  assert.deepEqual(rows[0], { date: '2010-02-03', numbers: [17, 22, 36, 37, 52], bonus: 24, extra: { multiplier: 2 } });
  assert.deepEqual(rows[2].extra.doublePlay, { numbers: [22, 23, 54, 65, 68], bonus: 23 });
  assert.deepEqual(rows[1].extra.doublePlay, { numbers: [35, 36, 40, 48, 51], bonus: 3 });
});

test('ny: powerball main numbers are sorted, bonus kept apart', () => {
  const d = parsePowerballRow({ draw_date: '2020-01-01T00:00:00.000', winning_numbers: '50 10 30 20 40 05' });
  assert.deepEqual(d, { date: '2020-01-01', numbers: [10, 20, 30, 40, 50], bonus: 5 });
  assert.throws(() => parsePowerballRow({ draw_date: '2020-01-01T00:00:00.000', winning_numbers: '1 2 3' }));
});

test('ny: mega millions', () => {
  const rows = fxJson('ny-megamillions.json').map(parseMegaMillionsRow);
  assert.deepEqual(rows[1], { date: '2026-11-24', numbers: [38, 42, 44, 45, 62], bonus: 16 });
});

test('fdj: date formats', () => {
  assert.equal(parseFdjDate('20110506'), '2011-05-06');
  assert.equal(parseFdjDate('24/11/2026'), '2026-11-24');
  assert.equal(parseFdjDate('23/09/16'), '2016-09-23');
  assert.throws(() => parseFdjDate('2016-09-23'));
});

test('fdj: CSV with DD/MM/YY dates, numbers and stars sorted', () => {
  const draws = parseFdjCsv(fx('fdj-ddmmyy.csv').toString('utf8'));
  assert.deepEqual(draws[0], { date: '2016-09-23', numbers: [14, 16, 39, 42, 49], bonus: [3, 9] });
  assert.equal(draws[1].date, '2016-09-20');
});

test('fdj: sorted cross-check column mismatch throws', () => {
  const csv =
    'date_de_tirage;boule_1;boule_2;boule_3;boule_4;boule_5;etoile_1;etoile_2;boules_gagnantes_en_ordre_croissant\n' +
    '20110506;28;16;20;22;11;4;9;-1-2-3-4-5-\n';
  assert.throws(() => parseFdjCsv(csv), /disagree/);
});

test('fdj: Latin-1 decoding fallback', () => {
  const latin1 = Buffer.from('num\xe9ro', 'latin1');
  assert.equal(decodeText(latin1), 'numéro');
  assert.equal(decodeText(Buffer.from('numéro', 'utf8')), 'numéro');
});

test('zip: deflate and stored entries', () => {
  const entries = readZip(fx('fdj-archive.zip'));
  assert.deepEqual(entries.map((e) => e.name), ['new.csv', 'old.csv']);
  const stored = readZip(fx('fdj-stored.zip'));
  assert.equal(stored[0].data.toString('utf8'), entries[1].data.toString('utf8'));
  assert.throws(() => readZip(Buffer.from('not a zip at all, definitely not a zip')), /ZIP/);
});

test('fdj: whole archive (UTF-8 header, YYYYMMDD and DD/MM/YYYY)', () => {
  const draws = parseFdjZip(fx('fdj-archive.zip'));
  assert.equal(draws.length, 4);
  assert.deepEqual(draws[0], { date: '2026-11-24', numbers: [3, 5, 37, 44, 49], bonus: [5, 6] });
  assert.deepEqual(draws[2], { date: '2011-05-06', numbers: [11, 16, 20, 22, 28], bonus: [4, 9] });
});

test('fdj: archive links and period end', () => {
  const links = extractArchiveLinks(fx('fdj-links.html').toString('utf8'));
  assert.equal(links.length, 6);
  const newest = links.reduce((a, b) => (a.endKey > b.endKey ? a : b));
  assert.equal(newest.endKey, 202611);
  assert.match(newest.url, /documentations\/[0-9a-f-]+$/);
  assert.equal(links.find((l) => /février 2004/.test(l.label)).endKey, 201105);
});
