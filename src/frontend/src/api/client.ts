import { ApiError } from './types';

// Thin fetch wrapper. Cookies carry the session; nothing identifying goes in the URL.
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = res.statusText || 'Request failed';
    try {
      const body = await res.json();
      message = body.detail ?? body.title ?? body.message ?? message;
    } catch { /* not JSON */ }
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

/** Downloads a file response (xlsx, pdf) and saves it in the browser. */
export async function download(path: string, fileName: string, accept: string): Promise<void> {
  const res = await fetch(`/api/v1${path}`, { credentials: 'include', headers: { Accept: accept } });
  if (!res.ok) throw new ApiError(res.status, res.statusText || 'Download failed');
  saveBlob(await res.blob(), fileName);
}

export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
