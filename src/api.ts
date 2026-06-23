import type { ApiRecord, AuthMode, Session } from "./types";

export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(status: number, detail: unknown) {
    super(typeof detail === "string" ? detail : `Request failed with status ${status}`);
    this.status = status;
    this.detail = detail;
  }
}

const normalizeBaseUrl = (baseUrl: string) => baseUrl.replace(/\/+$/, "");

const authHeaders = (session: Session, auth: AuthMode, hasBody: boolean) => {
  const headers: Record<string, string> = {};
  if (hasBody) headers["Content-Type"] = "application/json";
  if (auth === "admin" && session.adminToken) headers.Authorization = `Bearer ${session.adminToken}`;
  if (auth === "company" && session.companyApiKey) headers["x-api-key"] = session.companyApiKey;
  return headers;
};

export async function request<T>(
  session: Session,
  path: string,
  options: {
    method?: string;
    auth?: AuthMode;
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined>;
  } = {}
): Promise<T> {
  const query = new URLSearchParams();
  Object.entries(options.query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });

  const url = `${normalizeBaseUrl(session.baseUrl)}${path}${query.size ? `?${query}` : ""}`;
  const response = await fetch(url, {
    method: options.method ?? "GET",
    headers: authHeaders(session, options.auth ?? "admin", options.body !== undefined),
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
  return parseResponse<T>(response);
}

export async function formRequest<T>(session: Session, path: string, form: FormData, auth: AuthMode = "company"): Promise<T> {
  const headers: Record<string, string> = {};
  if (auth === "admin" && session.adminToken) headers.Authorization = `Bearer ${session.adminToken}`;
  if (auth === "company" && session.companyApiKey) headers["x-api-key"] = session.companyApiKey;
  const response = await fetch(`${normalizeBaseUrl(session.baseUrl)}${path}`, { method: "POST", headers, body: form });
  return parseResponse<T>(response);
}

async function parseResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  const data = text ? tryJson(text) : null;
  if (!response.ok) throw new ApiError(response.status, data ?? text);
  return data as T;
}

const tryJson = (value: string) => {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

export function toList(data: unknown): ApiRecord[] {
  if (Array.isArray(data)) return data as ApiRecord[];
  if (data && typeof data === "object") {
    const object = data as Record<string, unknown>;
    for (const key of ["data", "items", "results", "records"]) {
      if (Array.isArray(object[key])) return object[key] as ApiRecord[];
    }
  }
  return [];
}

export function compactPayload(values: Record<string, unknown>) {
  const payload: Record<string, unknown> = {};
  Object.entries(values).forEach(([key, value]) => {
    if (value === "" || value === undefined) return;
    payload[key] = value;
  });
  return payload;
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    const detail = typeof error.detail === "object" ? JSON.stringify(error.detail) : String(error.detail);
    return `${error.status}: ${detail}`;
  }
  return error instanceof Error ? error.message : String(error);
}
