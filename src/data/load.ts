import type { CityData, CityInfo, Coverage, LotsFile, PipelineCheck, VerificationFile } from './types';

const ATTEMPTS = 5;
const WAIT_MS = 300;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** fetch with up to 5 attempts, waiting 300 ms times the attempt number between them. */
export async function fetchRetry(url: string, init?: RequestInit): Promise<Response> {
  let last: unknown = null;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, init);
      if (res.ok) return res;
      last = new Error(`${res.status} ${res.statusText || 'error'} for ${url}`);
    } catch (e) {
      last = e;
    }
    if (attempt < ATTEMPTS) await sleep(WAIT_MS * attempt);
  }
  throw last instanceof Error ? last : new Error(String(last));
}

export async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetchRetry(url);
  return (await res.json()) as T;
}

let citiesPromise: Promise<CityInfo[]> | null = null;
export function loadCities(): Promise<CityInfo[]> {
  citiesPromise ??= fetchJson<CityInfo[]>('/data/cities.json');
  return citiesPromise;
}

const cityCache = new Map<string, Promise<CityData>>();

/** Loads the files of one city. A failed load is not cached. */
export function loadCity(id: string): Promise<CityData> {
  let p = cityCache.get(id);
  if (!p) {
    p = (async () => {
      const cities = await loadCities();
      const info = cities.find((c) => c.id === id);
      if (!info) throw new Error(`unknown city ${id}`);
      const base = `/data/${id}`;
      const [lots, coverage, verification, check] = await Promise.all([
        fetchJson<LotsFile>(`${base}/lots.json`),
        fetchJson<Coverage>(`${base}/coverage.json`),
        fetchJson<VerificationFile>(`${base}/verification.json`),
        fetchJson<PipelineCheck>(`${base}/pipeline_check.json`),
      ]);
      return { info, lots, coverage, verification, check };
    })();
    p.catch(() => cityCache.delete(id));
    cityCache.set(id, p);
  }
  return p;
}

/** Paths inside lots.json are relative to the city folder. */
export function assetUrl(city: string, rel: string): string {
  return `/data/${city}/${rel}`;
}
