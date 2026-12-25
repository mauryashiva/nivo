import type { ReactNode } from 'react';
import '@fontsource-variable/manrope';
import '@nivo/theme/globals.css';
import './styles.css';
export const metadata = {
  title: { default: 'Nivo • Everyday essentials', template: '%s | Nivo' },
  description: 'Explore electronics, fashion, homeware and more at Nivo.',
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
