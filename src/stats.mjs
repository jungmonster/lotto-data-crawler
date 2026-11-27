// Frequency statistics, computed only over draws under the current rules.
// 번호 통계. 현재 규칙이 적용된 구간의 회차만 쓴다.
// For fun only: every draw is independent. / 재미용이다. 매 추첨은 독립이다.
import { currentEra } from './games.mjs';

const WINDOWS = [52, 100];

function numberTable(draws, max, pick) {
  const rows = [];
  const last = draws.length - 1;
  for (let n = 1; n <= max; n++) {
    const row = { n, all: 0 };
    for (const w of WINDOWS) row[`last${w}`] = 0;
    let lastIdx = -1;
    draws.forEach((d, i) => {
      if (!pick(d).includes(n)) return;
      row.all++;
      for (const w of WINDOWS) if (i > last - w) row[`last${w}`]++;
      lastIdx = i;
    });
    row.lastSeenDate = lastIdx >= 0 ? draws[lastIdx].date : null;
    if (draws[0]?.round != null) row.lastSeenRound = lastIdx >= 0 ? draws[lastIdx].round : null;
    // draws since last appearance (0 = in the latest draw) / 마지막 출현 이후 지난 회차 수
    row.drawsSince = lastIdx >= 0 ? last - lastIdx : null;
    rows.push(row);
  }
  return rows;
}

function oddEven(draws) {
  const out = {};
  for (const d of draws) {
    const odd = d.numbers.filter((n) => n % 2 === 1).length;
    out[odd] = (out[odd] ?? 0) + 1;
  }
  return out; // key = number of odd main numbers / 키 = 홀수 개수
}

export function rangeBuckets(max, size = 10) {
  const b = [];
  for (let lo = 1; lo <= max; lo += size) b.push([lo, Math.min(lo + size - 1, max)]);
  return b;
}

function rangeCounts(draws, buckets) {
  const counts = buckets.map(() => 0);
  for (const d of draws)
    for (const n of d.numbers) {
      const i = buckets.findIndex(([lo, hi]) => n >= lo && n <= hi);
      counts[i]++;
    }
  return counts;
}

const windowed = (draws, fn) => {
  const o = { all: fn(draws) };
  for (const w of WINDOWS) o[`last${w}`] = fn(draws.slice(-w));
  return o;
};

/** Build stats.json content. / stats.json 내용을 만든다. */
export function computeStats(game, allDraws) {
  const era = currentEra(game);
  const draws = allDraws.filter((d) => d.date >= era.from);
  const bonusPick = (d) => (Array.isArray(d.bonus) ? d.bonus : [d.bonus]);
  const buckets = rangeBuckets(era.mainMax);
  const first = draws[0];
  const last = draws[draws.length - 1];
  return {
    game: game.id,
    note: 'For entertainment only. Draws are independent and unpredictable. / 재미용 통계이며 추첨은 독립적이고 예측할 수 없다.',
    rules: {
      since: era.from,
      main: { count: era.mainCount, min: 1, max: era.mainMax },
      // null when the game has no bonus number / 보너스가 없는 게임은 null
      bonus: era.bonusCount ? { count: era.bonusCount, min: 1, max: era.bonusMax } : null,
    },
    windows: ['all', ...WINDOWS.map((w) => `last${w}`)],
    drawCount: draws.length,
    firstDate: first?.date ?? null,
    lastDate: last?.date ?? null,
    ...(game.hasRound ? { firstRound: first?.round ?? null, lastRound: last?.round ?? null } : {}),
    main: numberTable(draws, era.mainMax, (d) => d.numbers),
    bonus: era.bonusCount ? numberTable(draws, era.bonusMax, bonusPick) : [],
    oddEven: windowed(draws, oddEven),
    ranges: {
      buckets: buckets.map(([lo, hi]) => `${lo}-${hi}`),
      ...windowed(draws, (ds) => rangeCounts(ds, buckets)),
    },
  };
}
