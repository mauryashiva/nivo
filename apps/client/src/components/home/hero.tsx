import type { ProductCard } from '@nivo/types';
import { Photo } from '@nivo/ui';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { preload } from 'react-dom';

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
export function Hero({ products }: { products: ProductCard[] }) {
  const slides = promotions.filter((promotion) => products.some((p) => p.id === promotion.id));
  const [index, setIndex] = useState(0);
  const slide = slides[index] ?? slides[0];
  const product = products.find((p) => p.id === slide?.id);
  if (!slide || !product) return null;
  const cover = product.image;
  const useCampaign = cover === '/api/art/headphones.webp' && slide.id === 'headphones';
  if (useCampaign) preload('/sound.webp', { as: 'image', fetchPriority: 'high' });
  return (
    <section
      aria-label="Featured collections"
      aria-roledescription="carousel"
      className={`hero slide-${promotions.indexOf(slide)}`}
    >
      {cover && !useCampaign && <Photo priority size="detail" className="campaign" src={cover} />}
      <div key={slide.id} className="hero-copy" aria-live="polite">
        <div className="eyebrow">
          <i />
          {slide.label}
        </div>
        <h1>{slide.title}</h1>
        <p>
          {product.brand} {product.name}
        </p>
        <Link className="btn" href={`/products/${slide.id}`}>
          Shop now <ArrowRight size={18} />
        </Link>
      </div>
      <div className="dots">
        {slides.map((s, i) => (
          <button
            type="button"
            key={s.id}
            aria-label={`Show ${s.title}`}
            aria-pressed={slide === s}
            onClick={() => setIndex(i)}
          />
        ))}
      </div>
      <div className="arrows">
        {[-1, 1].map((direction) => (
          <button
            type="button"
            key={direction}
            className="icon"
            aria-label={direction < 0 ? 'Previous slide' : 'Next slide'}
            onClick={() => setIndex((index + direction + slides.length) % slides.length)}
          >
            {direction === 1 ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
          </button>
        ))}
      </div>
    </section>
  );
}
