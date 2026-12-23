import './globals.css';
import type { Viewport } from 'next';

export const viewport: Viewport = { themeColor: '#0f5132', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
