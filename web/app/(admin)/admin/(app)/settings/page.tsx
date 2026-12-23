'use client';
import { useAuth } from '@/components/AuthProvider';
import { ShopSettingsForm } from '@/components/ShopSettingsForm';
import { useData } from '@/components/ui';
import { api, setSession } from '@/lib/api';
import { ROLE, when } from '@/lib/labels';

export default function Settings() {
  const { user, setUser } = useAuth();
  const { data: log } = useData<any[]>(user!.role === 'admin' ? '/audit' : null);
  return (
    <>
      <div className="card">
        <p className="font-bold">{user!.name}</p>
        <p className="text-sm text-stone-600">{user!.phone} · {ROLE[user!.role]}</p>
      </div>
      {user!.role === 'admin' && <ShopSettingsForm />}
      {['livreur', 'production'].includes(user!.role) && <p className="card text-stone-600">Votre espace sera disponible dans une prochaine version.</p>}
      <button className="btn-light w-full" onClick={async () => { await api('/auth/logout', {}).catch(() => {}); setSession(null); setUser(null); }}>Se déconnecter</button>
      {log && (
        <div className="card space-y-1">
          <h2 className="font-semibold">Journal des actions sensibles</h2>
          {log.map((l) => <p key={l._id} className="text-xs text-stone-500">{when(l.createdAt)} · {l.by?.name} · {l.action} {l.details?.sku ?? l.details?.name ?? l.details?.number ?? ''}</p>)}
        </div>
      )}
    </>
  );
}
