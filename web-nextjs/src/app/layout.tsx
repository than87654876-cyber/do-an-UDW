import type { Metadata } from 'next';
import { I18nProvider } from '@/context/i18n-context';
import { Navbar } from '@/components/Navbar';
import './globals.css';

export const metadata: Metadata = {
  title: 'PARKINGO — Tìm bãi giữ xe gần nhất miễn phí',
  description:
    'Tra cứu miễn phí bãi giữ xe gần bạn nhất, xem chỗ trống realtime từ cảm biến IoT ESP32 và mở chỉ đường ngay.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <I18nProvider>
          <Navbar />
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
