// Game definitions and rule eras. / 게임 정의와 규칙 구간.
// An era applies from `from` (inclusive) until the next era starts.
// 각 구간은 `from`(포함)부터 다음 구간 시작 전까지 적용된다.

export const GAMES = {
  'kr-lotto645': {
    id: 'kr-lotto645',
    name: 'Lotto 6/45 (Korea)',
    operator: 'Donghaeng Lottery (동행복권)',
    source: 'dhlottery.co.kr',
    sourceUrl: 'https://www.dhlottery.co.kr/lt645/result',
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
    hasRound: false,
    mainCount: 5,
    bonusCount: 2, // two "Lucky Stars" as an array / 별 2개(배열)
    eras: [
      { from: '2004-02-13', mainMax: 50, bonusMax: 9, maxGapDays: 7 },
      { from: '2011-05-10', mainMax: 50, bonusMax: 11, maxGapDays: 4 },
      { from: '2016-09-27', mainMax: 50, bonusMax: 12, maxGapDays: 4 },
    ],
  },
};

export const GLOBAL_GAMES = ['us-powerball', 'us-megamillions', 'eu-euromillions'];

/** Era that applies on `date` (YYYY-MM-DD). / 해당 날짜에 적용되는 규칙 구간. */
export function eraFor(game, date) {
  let found = null;
  for (const era of game.eras) if (date >= era.from) found = era;
  return found;
}

export const currentEra = (game) => game.eras[game.eras.length - 1];
