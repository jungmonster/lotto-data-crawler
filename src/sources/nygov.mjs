// data.ny.gov (Socrata) parsers for Powerball and Mega Millions.
// data.ny.gov(Socrata) 파워볼·메가밀리언 파서.
import { fetchWithRetry } from '../http.mjs';

const asc = (a, b) => a - b;
const toInts = (s) => String(s).trim().split(/\s+/).map(Number);

export const DATASETS = { 'us-powerball': 'd6yy-54nr', 'us-megamillions': '5xaw-6ayf' };

export function datasetUrl(id) {
  return `https://data.ny.gov/resource/${id}.json?$order=draw_date%20ASC&$limit=50000`;
}

/** "a b c d e pb" -> draw. / "a b c d e pb" 형식을 회차 객체로. */
export function parsePowerballRow(row) {
  const n = toInts(row.winning_numbers);
  if (n.length !== 6) throw new Error(`Powerball row needs 6 numbers: ${row.winning_numbers}`);
  const draw = { date: row.draw_date.slice(0, 10), numbers: n.slice(0, 5).sort(asc), bonus: n[5] };
  const extra = {};
  if (row.multiplier != null && row.multiplier !== '') extra.multiplier = Number(row.multiplier);
  if (row.double_play_winning_numbers) {
    const d = toInts(row.double_play_winning_numbers);
    if (d.length !== 6) throw new Error(`Double Play needs 6 numbers: ${row.double_play_winning_numbers}`);
    extra.doublePlay = { numbers: d.slice(0, 5).sort(asc), bonus: d[5] };
  }
  if (Object.keys(extra).length) draw.extra = extra;
  return draw;
}

export function parseMegaMillionsRow(row) {
  const n = toInts(row.winning_numbers);
  if (n.length !== 5) throw new Error(`Mega Millions row needs 5 numbers: ${row.winning_numbers}`);
  const draw = { date: row.draw_date.slice(0, 10), numbers: n.sort(asc), bonus: Number(row.mega_ball) };
  if (row.multiplier != null && row.multiplier !== '') draw.extra = { multiplier: Number(row.multiplier) };
  return draw;
}

/** One request per run returns the whole history. / 실행마다 요청 1회로 전체 이력을 받는다. */
export async function fetchNyGov(gameId) {
  const rows = await fetchWithRetry(datasetUrl(DATASETS[gameId]));
  if (!Array.isArray(rows)) throw new Error('Unexpected data.ny.gov response / 예상과 다른 응답');
  const parse = gameId === 'us-powerball' ? parsePowerballRow : parseMegaMillionsRow;
  return rows.map(parse);
}
