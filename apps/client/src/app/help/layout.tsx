import { Brand, ThemeControls } from '@nivo/ui';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import './help.css';

export default function HelpLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="site-header help-header">
        <div className="wrap flex items-center justify-between gap-3 py-3">
          <Link href="/" aria-label="Nivo home">
            <Brand />
          </Link>
          <div className="flex items-center gap-3 md:gap-6">
            <Link className="link" href="/">
              <ArrowLeft size={17} aria-hidden="true" />
              Shop
            </Link>
            <ThemeControls />
          </div>
        </div>
      </header>
      <main className="wrap help-main">{children}</main>
    </>
  );
}
