import type { ApiError as ApiErrorBody } from '@taskflow/contracts';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message);
  }
  get code() {
    return this.body.code;
  }
}

/** JSON fetch against /api/v1 with the session cookie. Errors carry {code, message, messageKey}. */
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    method: init.method ?? 'GET',
    credentials: 'same-origin',
    headers: init.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const body =
      data && typeof data === 'object' && 'code' in data
        ? (data as ApiErrorBody)
        : { code: 'INTERNAL', message: res.statusText, messageKey: 'errors.internal' };
    throw new ApiError(res.status, body);
  }
  return data as T;
}
