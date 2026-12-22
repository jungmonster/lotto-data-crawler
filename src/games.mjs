// Game definitions and rule eras. / 게임 정의와 규칙 구간.
// drawDays is informational (README, schedules). / drawDays 는 안내용(README·일정)이다.
// An era applies from `from` (inclusive) until the next era starts.
// 각 구간은 `from`(포함)부터 다음 구간 시작 전까지 적용된다.

export const GAMES = {
  'kr-lotto645': {
    id: 'kr-lotto645',
    name: 'Lotto 6/45 (Korea)',
    operator: 'Donghaeng Lottery (동행복권)',
    source: 'dhlottery.co.kr',
    sourceUrl: 'https://www.dhlottery.co.kr/lt645/result',
    drawDays: 'Sat ~20:35 KST',
    hasRound: true,
    mainCount: 6,
    bonusCount: 1, // single number / 숫자 하나
    bonusFromMainPool: true, // bonus is drawn from the same 1-45 pool / 보너스는 본번호와 같은 공에서 뽑는다
    eras: [{ from: '2002-12-07', mainMax: 45, bonusMax: 45, maxGapDays: 7 }],
  },
  'us-powerball': {
    id: 'us-powerball',
    name: 'Powerball (US)',
    operator: 'Multi-State Lottery Association',
    source: 'data.ny.gov (New York State Gaming Commission), dataset d6yy-54nr',
    sourceUrl: 'https://data.ny.gov/d/d6yy-54nr',
    drawDays: 'Mon, Wed, Sat 22:59 ET',
    hasRound: false,
    mainCount: 5,
    bonusCount: 1,
    eras: [
      { from: '2009-01-07', mainMax: 59, bonusMax: 39, maxGapDays: 4 },
      { from: '2012-01-15', mainMax: 59, bonusMax: 35, maxGapDays: 4 },
      { from: '2015-10-07', mainMax: 69, bonusMax: 26, maxGapDays: 4 },
    ],
  },
  'us-megamillions': {
    id: 'us-megamillions',
    name: 'Mega Millions (US)',
    operator: 'Mega Millions consortium',
    source: 'data.ny.gov (New York State Gaming Commission), dataset 5xaw-6ayf',
    sourceUrl: 'https://data.ny.gov/d/5xaw-6ayf',
    drawDays: 'Tue, Fri 23:00 ET',
    hasRound: false,
    mainCount: 5,
    bonusCount: 1,
    eras: [
      { from: '2002-05-17', mainMax: 52, bonusMax: 52, maxGapDays: 4 },
      { from: '2005-06-22', mainMax: 56, bonusMax: 46, maxGapDays: 4 },
      { from: '2013-10-22', mainMax: 75, bonusMax: 15, maxGapDays: 4 },
      { from: '2017-10-28', mainMax: 70, bonusMax: 25, maxGapDays: 4 },
      { from: '2025-04-08', mainMax: 70, bonusMax: 24, maxGapDays: 4 },
    ],
  },
  'eu-euromillions': {
    id: 'eu-euromillions',
    name: 'EuroMillions',
    operator: 'EuroMillions (FDJ and partner lotteries)',
    source: 'fdj.fr draw history archives (unofficial copy)',
    sourceUrl: 'https://www.fdj.fr/jeux-de-tirage/euromillions-my-million/historique',
    drawDays: 'Tue, Fri ~21:00 CET',
    hasRound: false,
    mainCount: 5,
    bonusCount: 2, // two "Lucky Stars" as an array / 별 2개(배열)
    eras: [
      { from: '2004-02-13', mainMax: 50, bonusMax: 9, maxGapDays: 7 },
      { from: '2011-05-10', mainMax: 50, bonusMax: 11, maxGapDays: 4 },
      { from: '2016-09-27', mainMax: 50, bonusMax: 12, maxGapDays: 4 },
    ],
  },
  'fr-loto': {
    id: 'fr-loto',
    name: 'Loto (France)',
    operator: 'Française des Jeux (FDJ)',
    source: 'fdj.fr Loto draw history archives (unofficial copy)',
    sourceUrl: 'https://www.fdj.fr/jeux-de-tirage/loto/historique',
    hasRound: false,
    drawDays: 'Mon, Wed, Sat ~20:30 CET',
    // 2008-10-04 까지는 6/49 + 보조번호(같은 공), 2008-10-06 부터 5/49 + 행운번호 1–10.
    eras: [
      // weekly at first: 1976-05-19 -> 1976-06-03 is the longest gap (15 days) / 초기에는 주 1회, 최대 간격 15일
      { from: '1976-05-19', mainCount: 6, mainMax: 49, bonusCount: 1, bonusMax: 49, bonusFromMainPool: true, maxGapDays: 15 },
      { from: '2008-10-06', mainCount: 5, mainMax: 49, bonusCount: 1, bonusMax: 10, bonusFromMainPool: false, maxGapDays: 4 },
    ],
  },
  'de-lotto6aus49': {
    id: 'de-lotto6aus49',
    name: 'LOTTO 6aus49 (Germany)',
    operator: 'Deutscher Lotto- und Totoblock (DLTB)',
    source: 'lotto.de draw statistics (unofficial copy)',
    sourceUrl: 'https://www.lotto.de/lotto-6aus49/lottozahlen',
    hasRound: false,
    drawDays: 'Wed ~18:25, Sat ~19:25 CET',
    backfill: { delayMs: 1000 }, // 초기 적재는 scripts/backfill.mjs / initial load via backfill
    mainCount: 6,
    bonusCount: 0, // Superzahl / Zusatzzahl go to extra / 슈퍼넘버·추가번호는 extra
    // lotto.de lists the Wednesday "7 aus 38" game (1982-04-28 .. 1986-05-28, 7 numbers of 1-38) under
    // 6aus49; Wednesday 6aus49 starts 1986-06-04. Those draws are dropped (only when they really have 7 numbers).
    // lotto.de 는 수요일 "7 aus 38"(1982-04-28~1986-05-28, 1–38 중 7개)을 6aus49 로 내보낸다.
    // 수요일 6aus49 는 1986-06-04 부터이므로 그 기간의 7개짜리 추첨은 뺀다.
    excludeDraws: [{ from: '1982-04-28', to: '1986-05-28', mainCount: 7, reason: 'Wednesday 7 aus 38' }],
    eras: [{ from: '1955-10-09', mainMax: 49, maxGapDays: 14 }],
  },
  'de-eurojackpot': {
    id: 'de-eurojackpot',
    name: 'Eurojackpot',
    operator: 'Eurojackpot (WestLotto and partner lotteries)',
    source: 'lotto.de draw statistics (unofficial copy)',
    sourceUrl: 'https://www.lotto.de/eurojackpot/zahlen',
    hasRound: false,
    drawDays: 'Tue, Fri ~20:00 CET',
    backfill: { delayMs: 1000 },
    mainCount: 5,
    bonusCount: 2, // two Euro numbers as an array / 유로 번호 2개(배열)
    eras: [
      { from: '2012-03-23', mainMax: 50, bonusMax: 8, maxGapDays: 7 },
      { from: '2014-10-10', mainMax: 50, bonusMax: 10, maxGapDays: 7 },
      { from: '2022-03-25', mainMax: 50, bonusMax: 12, maxGapDays: 4 },
    ],
  },
  'br-megasena': {
    id: 'br-megasena',
    name: 'Mega-Sena (Brazil)',
    operator: 'Caixa Econômica Federal',
    source: 'loterias.caixa.gov.br results API, fallback loterias-api mirror (unofficial copy)',
    sourceUrl: 'https://loterias.caixa.gov.br/Paginas/Mega-Sena.aspx',
    caixa: 'megasena',
    hasRound: true,
    sameDayDraws: true, // catch-up contests can share a date / 밀린 회차는 같은 날 추첨될 수 있다
    drawDays: 'Tue, Thu 21:00 and Sun BRT (no Saturday draw since 2026-07)',
    backfill: { delayMs: 1500 },
    mainCount: 6,
    bonusCount: 0,
    // 출처가 막혀도 이 날수(+0.5일)가 지나면 실패로 알린다(eras.maxGapDays 는 검증용이라 너무 길다)
    alertAfterDays: 4,
    eras: [{ from: '1996-03-11', mainMax: 60, maxGapDays: 31 }],
  },
  'br-lotofacil': {
    id: 'br-lotofacil',
    name: 'Lotofácil (Brazil)',
    operator: 'Caixa Econômica Federal',
    source: 'loterias.caixa.gov.br results API, fallback loterias-api mirror (unofficial copy)',
    sourceUrl: 'https://loterias.caixa.gov.br/Paginas/Lotofacil.aspx',
    caixa: 'lotofacil',
    hasRound: true,
    // e.g. 3715 and 3716 both on 2026-06-20 (Caixa lists 3716's date as 3715's next draw)
    // 예: 3715·3716 이 모두 2026-06-20 (카이샤 기록에서도 3715 의 다음 회차 날짜가 같은 날)
    sameDayDraws: true,
    drawDays: 'Mon–Fri 21:00 and Sun BRT (no Saturday draw since 2026-07)',
    backfill: { delayMs: 1500 },
    mainCount: 15,
    bonusCount: 0,
    // 출처가 막혀도 이 날수(+0.5일)가 지나면 실패로 알린다(eras.maxGapDays 는 검증용이라 너무 길다)
    alertAfterDays: 3,
    eras: [{ from: '2003-09-29', mainMax: 25, maxGapDays: 31 }],
  },
  'br-quina': {
    id: 'br-quina',
    name: 'Quina (Brazil)',
    operator: 'Caixa Econômica Federal',
    source: 'loterias.caixa.gov.br results API, fallback loterias-api mirror (unofficial copy)',
    sourceUrl: 'https://loterias.caixa.gov.br/Paginas/Quina.aspx',
    caixa: 'quina',
    hasRound: true,
    sameDayDraws: true, // e.g. 2153-2155 on 2009-11-25, 4906-4907 on 2019-02-20
    // Source typos, fixed only while the source still says `from`; the original goes to extra.sourceDate.
    // 출처의 날짜 오타. 출처 값이 `from` 일 때만 고치고 원래 값은 extra.sourceDate 에 남긴다.
    corrections: [
      // round 380 says 1997-03-12, between 379 (1998-03-08) and 381 (1998-03-15); 1998-03-12 is the Thursday draw
      // 380회가 1997-03-12 로 되어 있으나 379회(1998-03-08)와 381회(1998-03-15) 사이: 1998-03-12(목) 의 오타
      { round: 380, from: '1997-03-12', to: '1998-03-12' },
    ],
    drawDays: 'Mon–Fri 21:00 and Sun BRT (no Saturday draw since 2026-07)',
    backfill: { delayMs: 1500 },
    mainCount: 5,
    bonusCount: 0,
    // 출처가 막혀도 이 날수(+0.5일)가 지나면 실패로 알린다(eras.maxGapDays 는 검증용이라 너무 길다)
    alertAfterDays: 3,
    eras: [{ from: '1994-03-13', mainMax: 80, maxGapDays: 31 }],
  },
  // Taiwan Lottery API has returned HTTP 403 since 2026-12. Keep the history for offline use.
  'tw-lotto649': {
    id: 'tw-lotto649',
    status: 'paused',
    name: 'Lotto 6/49 大樂透 (Taiwan)',
    operator: 'Taiwan Lottery Co. (台灣彩券)',
    source: 'taiwanlottery.com yearly result archives and monthly results (unofficial copy)',
    sourceUrl: 'https://www.taiwanlottery.com/lotto/result/lotto649',
    taiwan: { api: 'Lotto649Result', list: 'lotto649Res', csv: '大樂透', firstYear: 2007 },
    hasRound: false,
    drawDays: 'Tue, Fri 20:30 TST',
    mainCount: 6,
    bonusCount: 1, // special number from the same 1-49 pool / 특별번호는 같은 공
    bonusFromMainPool: true,
    // 출처가 막혀도 이 날수(+0.5일)가 지나면 실패로 알린다(eras.maxGapDays 는 검증용이라 너무 길다)
    alertAfterDays: 4,
    eras: [{ from: '2004-01-05', mainMax: 49, bonusMax: 49, maxGapDays: 7 }],
  },
  'tw-superlotto638': {
    id: 'tw-superlotto638',
    status: 'paused',
    name: 'Super Lotto 威力彩 (Taiwan)',
    operator: 'Taiwan Lottery Co. (台灣彩券)',
    source: 'taiwanlottery.com yearly result archives and monthly results (unofficial copy)',
    sourceUrl: 'https://www.taiwanlottery.com/lotto/result/super_lotto638',
    taiwan: { api: 'SuperLotto638Result', list: 'superLotto638Res', csv: '威力彩', firstYear: 2008 },
    hasRound: false,
    drawDays: 'Mon, Thu 20:30 TST',
    mainCount: 6,
    bonusCount: 1, // second zone 1-8 / 2구역 1–8
    // 출처가 막혀도 이 날수(+0.5일)가 지나면 실패로 알린다(eras.maxGapDays 는 검증용이라 너무 길다)
    alertAfterDays: 4,
    eras: [{ from: '2008-01-24', mainMax: 38, bonusMax: 8, maxGapDays: 7 }],
  },
};

// GitHub Actions(미국 러너)에서 받는 게임. / Games fetched on GitHub Actions (US runners).
export const GLOBAL_GAMES = ['us-powerball', 'us-megamillions', 'eu-euromillions', 'fr-loto'];

// 한국 로컬 작업에서 받는 게임 (해외 IP 차단 가능성 또는 미국 러너 동작 미확인).
// Games fetched by the local job in Korea (foreign IPs may be blocked, or US runners not yet verified).
export const LOCAL_GAMES = [
  'kr-lotto645',
  'de-lotto6aus49',
  'de-eurojackpot',
  'br-megasena',
  'br-lotofacil',
  'br-quina',
];

/** Era that applies on `date` (YYYY-MM-DD). / 해당 날짜에 적용되는 규칙 구간. */
export function eraFor(game, date) {
  let found = null;
  for (const era of game.eras) if (date >= era.from) found = era;
  return found && eraRules(game, found);
}

/**
 * Era with the game-level defaults filled in (an era may change the number counts).
 * 게임 기본값을 채운 규칙 구간 (구간마다 번호 개수가 바뀔 수 있다).
 */
export function eraRules(game, era) {
  return {
    mainCount: game.mainCount,
    bonusCount: game.bonusCount,
    bonusFromMainPool: game.bonusFromMainPool ?? false,
    ...era,
  };
}

export const currentEra = (game) => eraRules(game, game.eras[game.eras.length - 1]);
