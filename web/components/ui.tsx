'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { STATUS } from '@/lib/labels';

export const Badge = ({ status, attempts }: { status: string; attempts?: number }) => (
  <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[status].color}`}>
    {STATUS[status].label}{status === 'PAS_DE_REPONSE' && attempts ? ` ${attempts}` : ''}
  </span>
);

export const Error = ({ text }: { text: string }) =>
  text ? <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{text}</p> : null;

export const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block space-y-1"><span className="text-sm text-stone-600">{label}</span>{children}</label>
);

/** Loads an API path and reloads when a realtime event arrives. */
export function useData<T>(path: string | null) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    if (!path) return;
    try { setData(await api<T>(path)); setError(''); }
    catch (e) { setError((e as globalThis.Error).message); }
  }, [path]);
  useEffect(() => {
    reload();
    window.addEventListener('data-changed', reload);
    return () => window.removeEventListener('data-changed', reload);
  }, [reload]);
  return { data, error, reload };
}

/** Runs a form action with a busy flag and an error message. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await fn(); return true; }
    catch (e) { setError((e as globalThis.Error).message); return false; }
    finally { setBusy(false); }
  };
  return { busy, error, run };
}
