import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { articles } from '@/components/help/articles';
import { findTopic, topics } from '@/components/help/topics';
import { pageMetadata } from '@/config/metadata';
import { helpPaths } from '@/lib/help';

type Props = { params: Promise<{ topic: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return topics.map(({ href }) => ({ topic: href.slice('/help/'.length) }));
}

async function readTopic({ params }: Props) {
  const topic = findTopic((await params).topic);
  if (!topic) notFound();
  return topic;
}

export async function generateMetadata(props: Props) {
  const { href, title, description } = await readTopic(props);
  return pageMetadata(href, title, description);
}

export default async function TopicPage(props: Props) {
  const current = await readTopic(props);
  const Icon = current.icon;
  const { intro, sections } = articles[current.href];
  const contact = current.href === helpPaths.contact;
  return (
    <>
      <Link className="link help-back" href="/help">
        <ArrowLeft size={16} aria-hidden="true" />
        Help centre
      </Link>
      <div className="help-layout">
        <nav className="help-topics" aria-label="Help and policies">
          {topics.map(({ title, href, icon: TopicIcon }) => (
            <Link key={href} href={href} aria-current={href === current.href ? 'page' : undefined}>
              <TopicIcon size={18} aria-hidden="true" />
              {title}
            </Link>
          ))}
        </nav>
        <article className="help-article">
          <div className="help-title">
            <span className="help-icon">
              <Icon aria-hidden="true" />
            </span>
            <h1>{current.title}</h1>
          </div>
          <p className="help-intro">{intro}</p>
          {sections.map(({ heading, body }) => (
            <section key={heading}>
              <h2>{heading}</h2>
              {body}
            </section>
          ))}
          <Link className="link help-action" href={contact ? '/' : helpPaths.contact}>
            {contact ? 'Continue shopping' : 'Contact us'}
            <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </article>
      </div>
    </>
  );
}
