import type { ReactNode } from 'react';
import '@fontsource-variable/manrope';
import '@nivo/theme/globals.css';
import './styles.css';
export const metadata = {
  title: { default: 'Nivo • Store admin', template: '%s | Nivo' },
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
