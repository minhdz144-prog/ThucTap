import { I18nProvider } from '@/features/i18n/i18n-provider';
import { Toaster } from '@/components/ui/sonner';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { QueryProvider } from '@/components/providers/query-provider';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Stockflow · Mini-WMS',
  description: 'Hệ thống quản lý kho nông sản',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans antialiased">
        <QueryProvider>
          <I18nProvider>
            {children}
            <ConfirmDialog />
            <Toaster />
          </I18nProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
