// Merge and validation. Any error means "do not write". / 병합과 검증. 오류가 하나라도 있으면 쓰지 않는다.
import { eraFor } from './games.mjs';

const keyOf = (game, d) => (game.hasRound ? `r${d.round}` : d.date);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Merge incoming draws into existing ones. Duplicate keys inside `incoming`
 * must be identical; incoming replaces existing (a correction) with a warning.
 * 새 데이터를 기존 데이터에 합친다. 새 데이터끼리 같은 회차가 다르면 오류,
 * 기존과 다르면 새 값으로 바꾸고 경고를 남긴다(운영사 정정 가능성).
 */
/**
 * Apply the game's known source rules to incoming draws: drop draws of another game listed under
 * this one (excludeDraws), fix date typos (corrections).
 * 게임에 정의된 출처 규칙 적용: 다른 게임이 섞인 추첨은 빼고(excludeDraws), 날짜 오타는 고친다(corrections).
 */
export function applyCorrections(game, draws) {
  const excluded = (d) =>
    (game.excludeDraws ?? []).some((x) => d.date >= x.from && d.date <= x.to && d.numbers?.length === x.mainCount);
  if (game.excludeDraws?.length) draws = draws.filter((d) => !excluded(d));
  if (!game.corrections?.length) return draws;
  return draws.map((d) => {
    const fix = game.corrections.find((c) => c.round === d.round && c.from === d.date);
    return fix ? { ...d, date: fix.to, extra: { ...d.extra, sourceDate: fix.from } } : d;
  });
}

export function mergeDraws(game, existing, incoming) {
  const errors = [];
  const warnings = [];
  const fresh = new Map();
  for (const d of applyCorrections(game, incoming)) {
    const k = keyOf(game, d);
    if (fresh.has(k) && !same(fresh.get(k), d)) errors.push(`conflicting duplicate in source: ${k}`);
    fresh.set(k, d);
  }
  const map = new Map(existing.map((d) => [keyOf(game, d), d]));
  for (const [k, d] of fresh) {
    if (map.has(k) && !same(map.get(k), d)) warnings.push(`changed upstream: ${k}`);
    map.set(k, d);
  }
  const draws = [...map.values()].sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : (a.round ?? 0) - (b.round ?? 0),
  );
  return { draws, errors, warnings };
}

function checkSet(label, values, count, max, errors) {
  if (!Array.isArray(values) || values.length !== count) {
    errors.push(`${label}: expected ${count} numbers, got ${JSON.stringify(values)}`);
    return;
  }
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!Number.isInteger(v) || v < 1 || v > max) errors.push(`${label}: ${v} out of range 1-${max}`);
    if (i > 0 && v <= values[i - 1]) errors.push(`${label}: not strictly ascending / 중복 또는 정렬 오류 ${values}`);
  }
}

const dayDiff = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;

/**
 * Validate the full draw list. / 전체 회차 목록 검증.
 * @param {object} opts.previousCount  draws in the file already on disk / 기존 파일 회차 수
 * @param {string} opts.today          YYYY-MM-DD (UTC) / 오늘 날짜
 * @param {boolean} opts.partial      a recent sample, not the full history (probe): round need not start at 1
 *                                     최근 일부만 검사할 때(probe) 첫 회차가 1이 아니어도 된다
 */
export function validateDraws(
  game,
  draws,
  { previousCount = 0, today = new Date().toISOString().slice(0, 10), partial = false } = {},
) {
  const errors = [];
  if (!draws.length) errors.push('no draws / 데이터 없음');
  if (draws.length < previousCount) errors.push(`draw count shrank ${previousCount} -> ${draws.length} / 회차 수 감소`);
  const maxDate = new Date(Date.parse(today) + 2 * 86400000).toISOString().slice(0, 10);

  draws.forEach((d, i) => {
    const label = game.hasRound ? `round ${d.round} (${d.date})` : d.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || Number.isNaN(Date.parse(d.date))) {
      errors.push(`${label}: bad date`);
      return;
    }
    if (d.date > maxDate) errors.push(`${label}: date in the future / 미래 날짜`);
    const era = eraFor(game, d.date);
    if (!era) {
      errors.push(`${label}: before the first known rule era / 규칙 구간 이전`);
      return;
    }
    // era carries the counts in force on that date / 구간에 그날의 번호 개수가 들어 있다
    checkSet(`${label} numbers`, d.numbers, era.mainCount, era.mainMax, errors);
    if (era.bonusCount === 0) {
      if (d.bonus !== undefined) errors.push(`${label}: unexpected bonus ${JSON.stringify(d.bonus)} / 보너스가 없어야 한다`);
    } else if (era.bonusCount === 1) {
      if (!Number.isInteger(d.bonus) || d.bonus < 1 || d.bonus > era.bonusMax)
        errors.push(`${label}: bonus ${d.bonus} out of range 1-${era.bonusMax}`);
      if (era.bonusFromMainPool && d.numbers?.includes(d.bonus))
        errors.push(`${label}: bonus duplicates a main number / 보너스 중복`);
    } else {
      checkSet(`${label} bonus`, d.bonus, era.bonusCount, era.bonusMax, errors);
    }
    if (game.hasRound && !Number.isInteger(d.round)) errors.push(`${label}: missing round`);

    if (i > 0) {
      const prev = draws[i - 1];
      // rounds decide the order; some games hold several contests on one day
      // 회차가 순서를 정하는 게임은 같은 날 여러 회차가 있을 수 있다
      const sameDayOk = game.sameDayDraws && game.hasRound && d.date === prev.date;
      if (d.date < prev.date || (d.date === prev.date && !sameDayOk))
        errors.push(`${label}: date not after ${prev.date} / 날짜 순서 오류`);
      // across an era change the previous era's (often weekly) gap still applies
      // 구간이 바뀌는 지점은 이전 구간(대개 주 1회)의 간격도 허용한다
      else if (dayDiff(prev.date, d.date) > Math.max(era.maxGapDays, eraFor(game, prev.date)?.maxGapDays ?? 0))
        errors.push(`${label}: gap of ${dayDiff(prev.date, d.date)} days after ${prev.date} / 누락 의심`);
      if (game.hasRound && d.round !== prev.round + 1)
        errors.push(`${label}: round not consecutive after ${prev.round} / 회차 불연속`);
    }
  });
  if (!partial && game.hasRound && draws.length && draws[0].round !== 1) errors.push(`first round is ${draws[0].round}, expected 1`);
  return errors;
}
