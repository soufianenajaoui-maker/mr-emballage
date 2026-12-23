import type { Metadata } from 'next';
import { AuthProvider } from '@/components/AuthProvider';

export const metadata: Metadata = {
  title: 'MR Emballage — Gestion',
  robots: { index: false },
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'MR Gestion' },
  icons: { apple: '/icon-192.png' },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
