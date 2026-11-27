// HTTP helpers with retry, timeout and request counting.
// 재시도·타임아웃·요청 횟수 집계가 들어간 HTTP 도우미.

export const BOT_UA =
  'lotto-data-crawler/1.0 (+https://github.com/jungmonster/lotto-data-crawler)';

// dhlottery.co.kr rejects non-browser clients. / 동행복권은 브라우저 UA 가 아니면 거절한다.
export const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

export const counter = { requests: 0 };

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Fetch a URL and return text, JSON or a Buffer. Retries with backoff.
 * URL 을 받아 text/json/Buffer 로 돌려준다. 실패하면 간격을 늘리며 재시도한다.
 */
export async function fetchWithRetry(url, { headers = {}, as = 'json', retries = 3, timeoutMs = 30000 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(2000 * 2 ** (attempt - 1));
    try {
      counter.requests++;
      const res = await fetch(url, {
        headers: { 'User-Agent': BOT_UA, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      if (as === 'buffer') return Buffer.from(await res.arrayBuffer());
      const text = await res.text();
      if (as === 'text') return text;
      try {
        return JSON.parse(text);
      } catch {
        throw new Error(`Non-JSON response from ${url} (blocked? 차단 의심): ${text.slice(0, 120)}`);
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}
