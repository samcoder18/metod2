const BASE: string = import.meta.env.VITE_API_URL ?? "";

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

const ACCESS_KEY = "bp_access_token";
const REFRESH_KEY = "bp_refresh_token";

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_KEY);
}

export function setTokens(access: string, refresh: string): void {
  localStorage.setItem(ACCESS_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

type Detail = string | Array<{ msg?: string }> | undefined;

function normalizeDetail(data: { detail?: Detail }, fallback: string): string {
  const d = data.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d) && d.length > 0 && d[0]?.msg) return d[0].msg as string;
  return fallback;
}

async function rawRequest(path: string, init: RequestInit): Promise<Response> {
  return fetch(`${BASE}${path}`, init);
}

async function tryRefresh(): Promise<boolean> {
  const refresh = localStorage.getItem(REFRESH_KEY);
  if (!refresh) return false;
  const r = await rawRequest("/auth/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refresh }),
  });
  if (!r.ok) return false;
  const data = (await r.json()) as { access_token: string; refresh_token: string };
  setTokens(data.access_token, data.refresh_token);
  return true;
}

export interface ApiOptions {
  method?: string;
  body?: unknown;
  auth?: boolean; // default true
}

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { method = options.body === undefined ? "GET" : "POST", body, auth = true } = options;
  const makeInit = (): RequestInit => {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const token = getAccessToken();
    if (auth && token) headers["Authorization"] = `Bearer ${token}`;
    return { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
  };
  let r = await rawRequest(path, makeInit());
  if (r.status === 401 && auth && (await tryRefresh())) {
    r = await rawRequest(path, makeInit());
  }
  if (r.status === 204) return undefined as T;
  const data: { detail?: Detail } = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, normalizeDetail(data, `HTTP ${r.status}`));
  return data as T;
}

export async function apiUpload<T>(path: string, file: File): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${getAccessToken()}` },
    body: form,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(res.status, normalizeDetail(data, "upload_failed"));
  }
  return res.json() as Promise<T>;
}
