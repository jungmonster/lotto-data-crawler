// Minimal ZIP reader (stored/deflate, no ZIP64) using only node:zlib.
// node:zlib 만으로 만든 최소 ZIP 해제기 (stored/deflate 만, ZIP64 미지원).
import { inflateRawSync } from 'node:zlib';

/**
 * Entry names: UTF-8 when flag bit 11 is set; otherwise try UTF-8, then Big5
 * (Taiwan Lottery archives before 2008 use Big5 names), then CP437-ish Latin-1.
 * 파일 이름: 플래그 11번 비트면 UTF-8, 아니면 UTF-8 → Big5(대만 2007 아카이브) → Latin-1 순으로 시도.
 */
export function decodeZipName(raw, flags = 0) {
  if (flags & 0x800) return raw.toString('utf8');
  for (const enc of ['utf-8', 'big5']) {
    try {
      return new TextDecoder(enc, { fatal: true }).decode(raw);
    } catch {
      // next encoding / 다음 인코딩
    }
  }
  return raw.toString('latin1');
}

/** @returns {{name: string, data: Buffer}[]} */
export function readZip(buf) {
  // End of central directory record / 중앙 디렉터리 끝 레코드 찾기
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Not a ZIP file (EOCD not found) / ZIP 파일이 아니다');
  const total = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries = [];
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Bad central directory / 중앙 디렉터리 손상');
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = decodeZipName(buf.subarray(p + 46, p + 46 + nameLen), flags);
    p += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) continue;
    if (buf.readUInt32LE(localOff) !== 0x04034b50) throw new Error('Bad local header / 로컬 헤더 손상');
    const start = localOff + 30 + buf.readUInt16LE(localOff + 26) + buf.readUInt16LE(localOff + 28);
    const raw = buf.subarray(start, start + compSize);
    let data;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = inflateRawSync(raw);
    else throw new Error(`Unsupported ZIP method ${method} / 지원하지 않는 압축 방식`);
    entries.push({ name, data });
  }
  return entries;
}
