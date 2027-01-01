import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { topics } from '@/components/help/topics';
import { pageMetadata } from '@/config/metadata';

export const metadata = pageMetadata(
  '/help',
  'Help centre',
  'Get help with Nivo orders, delivery, cancellations and refunds, or read our store policies.',
);

export default function HelpPage() {
  return (
    <>
      <div className="help-welcome">
        <p className="help-kicker">Nivo help centre</p>
        <h1>How can we help?</h1>
      </div>
      <nav className="help-grid" aria-label="Help and policies">
        {topics.map(({ href, title, description, icon: Icon }) => (
          <Link href={href} key={href} className="help-card">
            <span className="help-icon">
              <Icon aria-hidden="true" />
            </span>
            <div>
              <h2>{title}</h2>
              <p>{description}</p>
            </div>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        ))}
      </nav>
    </>
  );
}
