import './globals.css';
import type { Metadata, Viewport } from 'next';
import { AuthProvider } from '@/components/AuthProvider';

export const metadata: Metadata = {
  title: 'MR Emballage — Gestion',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'MR Gestion' },
  icons: { apple: '/icon-192.png' },
};
export const viewport: Viewport = { themeColor: '#0f5132', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body><AuthProvider>{children}</AuthProvider></body>
    </html>
  );
}
