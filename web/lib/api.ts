export interface User { id: string; name: string; phone: string; role: 'admin' | 'agent' | 'livreur' | 'production' }

// The access token lives in memory only; the refresh token is an httpOnly cookie.
let token = '';
let pending: Promise<User | null> | null = null;
export const getToken = () => token;

export function setSession(data: { accessToken: string; user: User } | null) {
  token = data?.accessToken ?? '';
  return data?.user ?? null;
}

/** One refresh at a time, across tabs too, because refresh tokens are single use. */
export function refresh(): Promise<User | null> {
  const run = async () => {
    const res = await fetch('/api/auth/refresh', { method: 'POST' });
    if (res.status === 401) return setSession(null);
    if (!res.ok) throw new Error('Serveur indisponible');
    return setSession(await res.json());
  };
  pending ??= (navigator.locks ? navigator.locks.request('refresh', run) : run())
    .finally(() => { pending = null; }) as Promise<User | null>;
  return pending;
}

export async function api<T = any>(path: string, body?: unknown, method?: string): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const send = () => fetch(`/api${path}`, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? (isForm ? (body as FormData) : JSON.stringify(body)) : undefined,
  });
  let res = await send();
  if (res.status === 401 && path !== '/auth/login') {
    if (await refresh()) res = await send();
    else window.location.assign('/admin/login');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Serveur indisponible');
  return data as T;
}

export async function download(path: string, filename: string) {
  await refresh();
  const res = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error('Téléchargement impossible');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await res.blob());
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
