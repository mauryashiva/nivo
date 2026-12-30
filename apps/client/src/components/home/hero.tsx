import type { ProductCard } from '@nivo/types';
import { Photo } from '@nivo/ui';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { preload } from 'react-dom';
import { Carousel } from '@/components/shared/carousel';

const promotions = [
  {
    label: 'New arrival',
    title: 'Sound, elevated.',
    id: 'headphones',
  },
  {
    label: 'The sneaker edit',
    title: 'Fresh steps.',
    id: 'sneaker',
  },
  {
    label: 'Made for everyday',
    title: 'Carry in style.',
    id: 'bag',
  },
];
export function Hero({ products, paused }: { products: ProductCard[]; paused: boolean }) {
  const slides = promotions.flatMap((slide, position) => {
    const product = products.find((p) => p.id === slide.id);
    if (!product) return [];
    const cover = product.image;
    const useCampaign = cover === '/api/art/headphones.webp' && slide.id === 'headphones';
    if (useCampaign) preload('/sound.webp', { as: 'image', fetchPriority: 'high' });
    return [
      {
        id: slide.id,
        title: slide.title,
        render: (active: boolean, next: boolean) => (
          <div className={`hero-panel slide-${position}`}>
            {cover && !useCampaign && (
              <Photo priority={active} eager={next} size="detail" className="campaign" src={cover} />
            )}
            <div className="hero-copy">
              <div className="eyebrow">
                <i />
                {slide.label}
              </div>
              {active ? (
                <h1 className="hero-title">{slide.title}</h1>
              ) : (
                <h2 className="hero-title">{slide.title}</h2>
              )}
              <p>
                {product.brand} {product.name}
              </p>
              <Link className="btn" draggable={false} href={`/products/${slide.id}`}>
                Shop now <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        ),
      },
    ];
  });
  if (!slides.length) return null;
  return (
    <Carousel
      key={slides.map((s) => s.id).join('/')}
      label="Featured collections"
      className="hero"
      slides={slides}
      paused={paused}
    />
  );
}
