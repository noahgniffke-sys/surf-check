export const USER_AGENT = "surf-check/1.0 (personal surf dashboard; https://github.com/noahgniffke-sys/surf-check)";

export async function getText(url: string, opts: { timeoutMs?: number; headers?: Record<string, string>; method?: string; body?: string } = {}): Promise<string> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), opts.timeoutMs ?? 9000);
  try {
    const r = await fetch(url, {
      method: opts.method ?? "GET",
      body: opts.body,
      headers: { "User-Agent": USER_AGENT, Accept: "*/*", ...(opts.headers ?? {}) },
      signal: ac.signal,
    });
    if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`);
    return await r.text();
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new Error(`timeout from ${new URL(url).host}`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function getJson<T = any>(url: string, opts: Parameters<typeof getText>[1] = {}): Promise<T> {
  return JSON.parse(await getText(url, opts)) as T;
}
