// FDJ EuroMillions history archives (ZIP of ';'-separated CSV).
// FDJ 유로밀리언 이력 아카이브 (ZIP 안의 ';' 구분 CSV).
import { fetchWithRetry, sleep } from '../http.mjs';
import { readZip } from '../zip.mjs';

export const HISTORY_PAGE = 'https://www.fdj.fr/jeux-de-tirage/euromillions-my-million/historique';
const LINK_RE =
  /aria-label="([^"]*)"\s+href="(https:\/\/www\.sto\.api\.fdj\.fr\/anonymous\/service-draw-info\/v3\/documentations\/[A-Za-z0-9-]+)"/g;
const MONTHS = {
  janvier: 1, fevrier: 2, février: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7,
  aout: 8, août: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12, décembre: 12,
};

/**
 * Extract archive links and their period end from the history page.
 * 이력 페이지에서 아카이브 링크와 기간 끝(연·월)을 뽑는다.
 * @returns {{url: string, label: string, endKey: number|null}[]}
 */
export function extractArchiveLinks(html) {
  const seen = new Map();
  for (const m of html.matchAll(LINK_RE)) {
    const [, label, url] = m;
    if (seen.has(url)) continue;
    const end = /à\s+(\S+)\s+(\d{4})/i.exec(label);
    const month = end ? MONTHS[end[1].toLowerCase()] : undefined;
    seen.set(url, { url, label, endKey: month ? Number(end[2]) * 100 + month : null });
  }
  return [...seen.values()];
}

/** Decode as UTF-8, fall back to Latin-1. / UTF-8 로 읽고 안 되면 Latin-1. */
export function decodeText(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('latin1').decode(buf);
  }
}

/** Dates appear as YYYYMMDD, DD/MM/YYYY or DD/MM/YY. / 날짜 형식이 세 가지다. */
export function parseFdjDate(s) {
  s = s.trim();
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{2})\/(\d{2})\/(\d{4}|\d{2})$/.exec(s);
  if (m) return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${m[2]}-${m[1]}`;
  throw new Error(`Unknown FDJ date: ${s}`);
}

/** Parse one CSV file into draws. / CSV 하나를 회차 목록으로. */
export function parseFdjCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const header = lines[0].split(';').map((h) => h.trim());
  const col = (name) => {
    const i = header.indexOf(name);
    if (i < 0) throw new Error(`FDJ CSV missing column ${name}`);
    return i;
  };
  const iDate = col('date_de_tirage');
  const iBalls = [1, 2, 3, 4, 5].map((k) => col(`boule_${k}`));
  const iStars = [1, 2].map((k) => col(`etoile_${k}`));
  // Optional cross-check columns like "-3-5-37-44-49-". / 정렬된 번호 열이 있으면 교차 검증한다.
  const iSortedBalls = header.indexOf('boules_gagnantes_en_ordre_croissant');
  const iSortedStars = header.indexOf('etoiles_gagnantes_en_ordre_croissant');
  const sortedCol = (f, i) => f[i].split('-').filter(Boolean).map(Number).join(',');
  return lines.slice(1).map((line) => {
    const f = line.split(';');
    const draw = {
      date: parseFdjDate(f[iDate]),
      numbers: iBalls.map((i) => Number(f[i])).sort((a, b) => a - b),
      bonus: iStars.map((i) => Number(f[i])).sort((a, b) => a - b),
    };
    if (
      (iSortedBalls >= 0 && f[iSortedBalls] && sortedCol(f, iSortedBalls) !== draw.numbers.join(',')) ||
      (iSortedStars >= 0 && f[iSortedStars] && sortedCol(f, iSortedStars) !== draw.bonus.join(','))
    )
      throw new Error(`FDJ row ${draw.date}: sorted columns disagree / 정렬 열 불일치`);
    return draw;
  });
}

/** Parse every CSV inside a ZIP buffer. / ZIP 안의 모든 CSV 를 읽는다. */
export function parseFdjZip(buf) {
  return readZip(buf)
    .filter((e) => e.name.toLowerCase().endsWith('.csv'))
    .flatMap((e) => parseFdjCsv(decodeText(e.data)));
}

/**
 * Download archives. With existing data only the newest archive is fetched.
 * 기존 데이터가 있으면 가장 최근 아카이브 하나만 받는다 (요청 최소화).
 */
export async function fetchFdj({ incremental, log = () => {} } = {}) {
  const html = await fetchWithRetry(HISTORY_PAGE, { as: 'text' });
  let links = extractArchiveLinks(html);
  if (!links.length) throw new Error('No FDJ archive links found / 아카이브 링크를 찾지 못했다');
  if (incremental && links.every((l) => l.endKey)) {
    const max = Math.max(...links.map((l) => l.endKey));
    links = links.filter((l) => l.endKey === max);
  }
  const draws = [];
  for (const link of links) {
    await sleep(1000);
    log(`  eu: ${link.label}`);
    draws.push(...parseFdjZip(await fetchWithRetry(link.url, { as: 'buffer' })));
  }
  return draws;
}
