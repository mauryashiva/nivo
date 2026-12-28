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
      {/* Browser extensions can add attributes such as location before hydration. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
