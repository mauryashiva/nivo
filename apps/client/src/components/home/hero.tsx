import type { Product } from '@nivo/types';
import { Photo } from '@nivo/ui';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

const promotions = [
  {
    label: 'New arrival',
    title: 'Sound, elevated.',
    copy: 'Sonic Air Pro wireless headphones',
    id: 'headphones',
    image: '',
  },
  {
    label: 'The sneaker edit',
    title: 'Fresh steps.',
    copy: 'Stride Court Classic sneakers',
    id: 'sneaker',
    image: 'sneaker',
  },
  {
    label: 'Made for everyday',
    title: 'Carry in style.',
    copy: 'Lune everyday leather tote',
    id: 'bag',
    image: 'bag',
  },
];
export function Hero({ products }: { products: Product[] }) {
  const slides = promotions.filter((promotion) => products.some((p) => p.id === promotion.id));
  const [index, setIndex] = useState(0);
  const slide = slides[index];
  if (!slide) return null;
  return (
    <section
      aria-label="Featured collections"
      aria-roledescription="carousel"
      className={`hero slide-${promotions.indexOf(slide)}`}
    >
      {slide.image && <Photo className="campaign" src={`/api/art/${slide.image}.webp`} />}
      <div key={slide.id} className="hero-copy" aria-live="polite">
        <div className="eyebrow">
          <i />
          {slide.label}
        </div>
        <h1>{slide.title}</h1>
        <p>{slide.copy}</p>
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
            aria-pressed={index === i}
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
