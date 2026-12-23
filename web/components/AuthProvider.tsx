'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { refresh, type User } from '@/lib/api';

const Ctx = createContext<{ user: User | null; ready: boolean; setUser: (u: User | null) => void }>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    refresh().then(setUser).catch(() => {}).finally(() => setReady(true));
    navigator.serviceWorker?.register('/sw.js').catch(() => {});
  }, []);
  return <Ctx.Provider value={{ user, ready, setUser }}>{children}</Ctx.Provider>;
}
