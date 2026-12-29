import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { ClientErrorBoundary } from './components/ClientErrorBoundary';
import BackgroundLayer from './components/BackgroundLayer';
import AppShell from './components/AppShell';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'Yukari - Image',
  description: 'Yukari - Image',
  icons: {
    icon: [
      { url: '/static/icon.png', type: 'image/png' },
      { url: '/static/favicon.ico', sizes: 'any' },
    ],
    apple: [{ url: '/static/icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

// 默认暗色模式；仅在用户显式切到亮色时移除 dark class，防止首屏白闪
const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('theme');
    var isDark = saved ? saved !== 'light' : true;
    document.documentElement.classList.toggle('dark', isDark);
  } catch (e) {
    document.documentElement.classList.add('dark');
  }
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" className={`dark ${inter.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen flex flex-col antialiased relative">
        <BackgroundLayer />

        <ClientErrorBoundary>
          <AppShell>{children}</AppShell>
        </ClientErrorBoundary>
      </body>
    </html>
  );
}
