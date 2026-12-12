import type { Metadata } from 'next';
import '@fontsource-variable/inter/index.css';
import './globals.css';
import './center.css';
import { AppShell } from '@/components/layout/TopNav';
import { LanguageProvider } from '@/lib/i18n';
import { Toaster } from 'sonner';

export const metadata: Metadata = { title: 'AIHome · Personal AI Center', description: 'Manage your local AI tools, accounts, usage and tasks.' };

const init = "try{document.documentElement.dataset.theme=localStorage.getItem('aihome.theme.v1')||'system'}catch{}";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: init }}/></head>
    <body><LanguageProvider><AppShell>{children}</AppShell><Toaster position="bottom-right"/></LanguageProvider></body>
  </html>;
}
