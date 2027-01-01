import type { Metadata } from 'next';

const homeTitle = 'Nivo • Everyday essentials';
const homeDescription = 'Explore electronics, fashion, homeware and more at Nivo.';
const origin = new URL(process.env.STOREFRONT_URL || 'https://nivo-client.vercel.app').origin;
const image = {
  url: new URL('/nivo-share.jpg', origin).href,
  alt: 'Nivo storefront on desktop and mobile, featuring headphones and sneakers',
};

export const rootMetadata: Metadata = {
  metadataBase: new URL(origin),
  title: { default: homeTitle, template: '%s | Nivo' },
  description: homeDescription,
};

export function pageMetadata(path: string, title?: string, description = homeDescription): Metadata {
  const shareTitle = title ? `${title} | Nivo` : homeTitle;
  return {
    ...(title && { title }),
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      siteName: 'Nivo',
      locale: 'en_IN',
      url: path,
      title: shareTitle,
      description,
      images: [{ ...image, type: 'image/jpeg', width: 1200, height: 630 }],
    },
    twitter: { card: 'summary_large_image', title: shareTitle, description, images: [image] },
  };
}
