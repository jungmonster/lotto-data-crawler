// Parser tests for France Loto, lotto.de, Caixa and Taiwan Lottery on fixed offline samples.
// 프랑스 로또·lotto.de·카이샤·대만 파서를 고정 오프라인 샘플로 테스트한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GAMES } from '../src/games.mjs';
import { parseBrDate, parseCaixa } from '../src/sources/caixa.mjs';
import { extractArchiveLinks, isRegularLoto, parseLotoCsv, parseLotoZip } from '../src/sources/fdj.mjs';
import {
  berlinDate,
  berlinMidnightMs,
  euBerlinOffsetHours,
  parseEurojackpotDraw,
  parseHistory,
  parseLottoDraws,
} from '../src/sources/lottode.mjs';
import { parseTwCsv, parseTwMonth, parseTwZip } from '../src/sources/taiwan.mjs';
import { decodeZipName, readZip } from '../src/zip.mjs';

const fx = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
const fxJson = (name) => JSON.parse(fx(name).toString('utf8'));
const TW649 = GAMES['tw-lotto649'].taiwan;
const TW638 = GAMES['tw-superlotto638'].taiwan;

// ---- France Loto / 프랑스 로또 ----

test('fr-loto: old CSV (6 balls + complementary), 2nd draw of the day goes to extra', () => {
  const draws = parseLotoCsv(fx('fdj-loto-old.csv').toString('utf8'));
  assert.equal(draws.length, 2); // 2008-10-04 has 1st and 2nd draws, 1976-05-19 one / 2008-10-04 는 1·2차
  assert.deepEqual(draws[0], {
    date: '2008-10-04',
    numbers: [9, 12, 16, 25, 27, 36],
    bonus: 48,
    extra: { drawId: 2008080, secondDraw: { numbers: [15, 16, 32, 33, 42, 49], bonus: 37 } },
  });
  assert.deepEqual(draws[1], { date: '1976-05-19', numbers: [15, 27, 31, 33, 36, 48], bonus: 34, extra: { drawId: 1976001 } });
});

test('fr-loto: new CSV (5 balls + numéro chance), "second tirage" columns ignored', () => {
  const draws = parseLotoCsv(fx('fdj-loto-new.csv').toString('utf8'));
  assert.deepEqual(draws[0], { date: '2026-11-25', numbers: [9, 15, 20, 35, 42], bonus: 8, extra: { drawId: 26141 } });
  assert.deepEqual(draws[1], { date: '2026-11-23', numbers: [2, 10, 24, 30, 45], bonus: 1, extra: { drawId: 26140 } });
});

test('fr-loto: sorted combination column must agree', () => {
  const [head, row] = fx('fdj-loto-new.csv').toString('utf8').split('\n');
  assert.throws(() => parseLotoCsv(`${head}\n${row.replace('9-15-20-35-42+8', '9-15-20-35-42+9')}\n`), /disagrees/);
});

test('fr-loto: ZIP with both eras', () => {
  const draws = parseLotoZip(fx('fdj-loto.zip'));
  assert.deepEqual(draws.map((d) => d.date), ['2026-11-25', '2026-11-23', '2008-10-04', '1976-05-19']);
});

test('fr-loto: only regular Loto archives (no Grand Loto / Super Loto)', () => {
  const links = extractArchiveLinks(fx('fdj-loto-links.html').toString('utf8'));
  assert.equal(links.length, 11);
  const loto = links.filter((l) => isRegularLoto(l.label));
  assert.equal(loto.length, 5);
  assert.ok(loto.every((l) => !/Grand|Super/.test(l.label)));
  assert.equal(Math.max(...loto.map((l) => l.endKey)), 202611);
});

// ---- lotto.de / 독일 ----

test('de: Berlin dates across DST and history (Intl)', () => {
  assert.equal(berlinDate(-449110800000), '1955-10-09'); // 1955-10-08T23:00Z, CET
  assert.equal(berlinDate(1748642400000), '2025-05-31'); // 2025-05-30T22:00Z, CEST
  assert.equal(berlinDate(1795561200000), '2026-11-25'); // CET
  assert.equal(berlinMidnightMs('2025-05-31'), 1748642400000);
  assert.equal(berlinMidnightMs('2026-11-25'), 1795561200000);
  // switch days: midnight is before the 02:00/03:00 change / 전환일 자정은 전환 전 시각
  assert.equal(berlinMidnightMs('2026-03-29'), Date.UTC(2026, 2, 28, 23)); // CET until 02:00
  assert.equal(berlinMidnightMs('2026-10-25'), Date.UTC(2026, 9, 24, 22)); // CEST until 03:00
  // German rules before 1996: DST ended in September / 1996년 이전 독일은 9월에 서머타임 종료
  assert.equal(berlinMidnightMs('1985-09-29'), Date.UTC(1985, 8, 28, 22));
  assert.equal(berlinMidnightMs('1985-10-06'), Date.UTC(1985, 9, 5, 23));
});

test('de: drawDate with a wrong summer-time offset still maps to the right day (1977, no DST)', () => {
  // lotto.de returns 1977-04-08T22:00Z (midnight CEST) for the 1977-04-09 draw; Berlin was on CET
  // lotto.de 는 1977-04-09 추첨을 22:00Z(서머타임 자정)로 주지만 1977년 베를린은 CET 였다
  assert.equal(berlinDate(229384800000), '1977-04-09');
  assert.equal(berlinMidnightMs('1977-04-09'), 229388400000); // what we request: real CET midnight
  const draw = parseLottoDraws([{ drawDate: 229384800000, gameType: { name: 'LOTTO 6aus49 Samstag' },
    drawNumbersCollection: [1, 2, 3, 4, 5, 6].map((drawNumber) => ({ drawNumber })), extraNumber: 7 }], '1977-04-09');
  assert.equal(draw.date, '1977-04-09');
  assert.equal(berlinDate(229384800000, { intl: false }), '1977-04-09');
});

test('de: DST fallback without Intl matches Intl since 1996', () => {
  assert.equal(euBerlinOffsetHours('2026-03-28'), 1);
  assert.equal(euBerlinOffsetHours('2026-03-29'), 1); // switch after midnight / 자정 이후 전환
  assert.equal(euBerlinOffsetHours('2026-03-30'), 2);
  assert.equal(euBerlinOffsetHours('2026-10-25'), 2);
  assert.equal(euBerlinOffsetHours('2026-10-26'), 1);
  for (let t = Date.UTC(1996, 0, 1); t < Date.UTC(2031, 0, 1); t += 86400000) {
    const ymd = new Date(t).toISOString().slice(0, 10);
    assert.equal(berlinMidnightMs(ymd, { intl: false }), berlinMidnightMs(ymd), ymd);
    assert.equal(berlinDate(berlinMidnightMs(ymd), { intl: false }), ymd);
  }
});

test('de: history lists draw dates oldest first', () => {
  assert.deepEqual(parseHistory(fxJson('de-history.json')), ['2025-05-21', '2025-05-24', '2025-05-28', '2025-05-31']);
  assert.throws(() => parseHistory({ error: 'x' }), /Unexpected/);
});

test('de: 6aus49 Wednesday A/B (1990), Zusatzzahl in extra, no bonus', () => {
  const d = parseLottoDraws(fxJson('de-lotto-1990.json'), '1990-05-16');
  assert.deepEqual(d, {
    date: '1990-05-16',
    numbers: [1, 3, 6, 12, 16, 40],
    extra: { zusatzzahl: 9, secondDraw: { numbers: [2, 3, 22, 30, 45, 46], zusatzzahl: 38 } },
  });
  assert.throws(() => parseLottoDraws(fxJson('de-lotto-1990.json'), '1990-05-17'), /date mismatch/);
  assert.throws(() => parseLottoDraws([], '1990-05-16'), /expected one main draw/);
});

test('de: 6aus49 today (Superzahl, numbers sorted)', () => {
  assert.deepEqual(parseLottoDraws([fxJson('de-lotto-last.json')]), {
    date: '2026-11-25',
    numbers: [3, 6, 14, 16, 24, 43],
    extra: { superNumber: 6 },
  });
});

test('de: Eurojackpot type 0 = numbers, type 1 = Euro numbers', () => {
  assert.deepEqual(parseEurojackpotDraw(fxJson('de-eurojackpot.json'), '2026-11-24'), {
    date: '2026-11-24',
    numbers: [22, 32, 35, 36, 40],
    bonus: [3, 9],
  });
  assert.throws(() => parseEurojackpotDraw({}, '2026-11-25'), /no draw/);
});

// ---- Caixa / 브라질 ----

test('br: Caixa result -> round, date, sorted numbers, prize tier 1', () => {
  assert.deepEqual(parseCaixa(fxJson('caixa-megasena.json')), {
    round: 3091,
    date: '2026-11-26',
    numbers: [4, 19, 22, 23, 28, 37],
    extra: { firstPrizeWinners: 0, firstPrizeAmountBRL: 0 },
  });
});

test('br: Quina second draw is ignored, odd responses rejected', () => {
  const q = {
    numero: 7000,
    dataApuracao: '01/02/2026',
    listaDezenas: ['80', '04', '11', '40', '45'],
    listaDezenasSegundoSorteio: ['01', '02', '03', '04', '05'],
    listaRateioPremio: [{ faixa: 1, numeroDeGanhadores: 2, valorPremio: 1234.5 }],
  };
  assert.deepEqual(parseCaixa(q), {
    round: 7000,
    date: '2026-02-01',
    numbers: [4, 11, 40, 45, 80],
    extra: { firstPrizeWinners: 2, firstPrizeAmountBRL: 1234.5 },
  });
  assert.throws(() => parseCaixa({ Message: 'error' }), /Unexpected Caixa/);
  assert.equal(parseBrDate('11/03/1996'), '1996-03-11');
  assert.throws(() => parseBrDate('1996-03-11'));
});

// ---- Taiwan / 대만 ----

test('zip: Big5 file names (2007 archive, no UTF-8 flag) and UTF-8 flag', () => {
  const names = readZip(fx('tw-2007.zip')).map((e) => e.name);
  assert.ok(names.includes('96/大樂透_2007.csv'), names.join());
  assert.ok(names.includes('96/6_38樂透彩_2007.csv'));
  assert.equal(decodeZipName(Buffer.from('大樂透', 'utf8'), 0x800), '大樂透');
  assert.equal(decodeZipName(Buffer.from([0xa4, 0x6a, 0xbc, 0xd6, 0xb3, 0x7a]), 0), '大樂透'); // Big5 bytes
});

test('tw: 大樂透 from the 2007 Big5 archive; 2007 has no 威力彩', () => {
  const draws = parseTwZip(fx('tw-2007.zip'), TW649);
  assert.equal(draws.length, 104);
  assert.deepEqual(draws[0], { date: '2007-01-02', numbers: [13, 21, 23, 27, 31, 49], bonus: 19, extra: { period: 96000001 } });
  assert.throws(() => parseTwZip(fx('tw-2007.zip'), TW638), /expected one 威力彩 CSV/);
});

test('tw: CSV dates without zero padding, extra product file excluded by name', () => {
  const csv = '遊戲名稱,期別,開獎日期,銷售總額,銷售注數,總獎金,獎號1,獎號2,獎號3,獎號4,獎號5,獎號6,第二區\n' +
    '威力彩,113000097,2024/12/2,1,1,1,38,1,7,22,13,30,08\n';
  assert.deepEqual(parseTwCsv(csv), [{ date: '2024-12-02', numbers: [1, 7, 13, 22, 30, 38], bonus: 8, extra: { period: 113000097 } }]);
});

test('tw: monthly JSON, "no data yet" is empty, bad responses throw', () => {
  const draws = parseTwMonth(fxJson('tw-lotto649-month.json'), TW649);
  assert.deepEqual(draws[0], { date: '2024-01-30', numbers: [7, 19, 30, 38, 40, 45], bonus: 27, extra: { period: 113000009 } });
  assert.equal(draws.length, 2);
  assert.deepEqual(parseTwMonth({ rtCode: 9999, rtMsg: '尚無此資料', content: null }, TW649), []);
  assert.throws(() => parseTwMonth({ rtCode: 0, content: {} }, TW649), /Unexpected/);
});

test('fromMirror: 예비 출처(loterias-api) 응답을 공식과 같은 회차로', async () => {
  const { fromMirror } = await import('../src/sources/caixa.mjs');
  const mirror = {
    concurso: 3091, data: '26/11/2026', dezenas: ['04', '19', '22', '23', '28', '37'],
    premiacoes: [{ descricao: '6 acertos', faixa: 1, ganhadores: 0, valorPremio: 0 }, { faixa: 2, ganhadores: 64, valorPremio: 25521.49 }],
  };
  assert.deepEqual(parseCaixa(fromMirror(mirror)), {
    round: 3091, date: '2026-11-26', numbers: [4, 19, 22, 23, 28, 37],
    extra: { firstPrizeWinners: 0, firstPrizeAmountBRL: 0 },
  });
  assert.throws(() => fromMirror({ error: 'x' }));
});
