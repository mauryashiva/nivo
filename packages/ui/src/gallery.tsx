'use client';
import type { Product, Variant } from '@nivo/types';
import { gallery } from '@nivo/types/display';
import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { Photo } from './primitives';

export function Gallery({
  product,
  variant,
  children,
}: {
  product: Product;
  variant: Variant;
  children?: ReactNode;
}) {
  const matched = gallery({ media: product.media ?? [], dimensions: product.dimensions ?? [] }, variant);
  const items = matched.length ? matched : [{ src: variant.image, alt: product.name }];
  const [selected, select] = useState('');
  const start = useRef<number | null>(null);
  const zoom = useRef<HTMLDialogElement>(null);
  const index = Math.max(
    0,
    items.findIndex((m) => m.src === selected),
  );
  const current = items[index];
  if (!current?.src) return <div className="art aspect-square">No image yet</div>;
  function move(by: number) {
    select(items[(index + by + items.length) % items.length]?.src ?? '');
  }
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => {
      start.current = e.touches.length === 1 ? (e.touches[0]?.clientX ?? null) : null;
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const x = e.changedTouches[0]?.clientX;
      if (start.current !== null && x !== undefined && Math.abs(x - start.current) > 40)
        move(x < start.current ? 1 : -1);
      start.current = null;
    },
  };
  return (
    <div className="image-gallery">
      <div className="art relative" {...swipe}>
        <button
          type="button"
          className="gallery-open"
          aria-label="Zoom product image"
          onClick={() => zoom.current?.showModal()}
        >
          <Photo priority size="detail" src={current.src} alt={current.alt || product.name} />
          <Maximize2 size={18} className="absolute bottom-4 right-4" />
        </button>
        {children}
      </div>
      {items.length > 1 && (
        <div className="gallery-strip">
          {items.map((m, i) => (
            <button
              type="button"
              key={m.src}
              aria-label={`Image ${i + 1} of ${items.length}`}
              aria-pressed={index === i}
              onClick={() => select(m.src)}
            >
              <Photo src={m.src} />
            </button>
          ))}
        </div>
      )}
      <dialog className="popup gallery-zoom" ref={zoom} aria-label="Product image">
        <div className="flex justify-between items-center">
          <b>
            {index + 1} / {items.length}
          </b>
          <button
            className="icon"
            type="button"
            aria-label="Close image"
            onClick={() => zoom.current?.close()}
          >
            <X />
          </button>
        </div>
        <div className="zoom-stage" {...swipe}>
          {items.length > 1 && (
            <button type="button" aria-label="Previous image" className="icon" onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
          )}
          <img src={current.src} alt="" aria-label={current.alt || product.name} />
          {items.length > 1 && (
            <button type="button" aria-label="Next image" className="icon" onClick={() => move(1)}>
              <ChevronRight />
            </button>
          )}
        </div>
      </dialog>
    </div>
  );
}

export function VariantChoices({
  product,
  variant,
  change,
}: {
  product: Product;
  variant: Variant;
  change: (v: Variant) => void;
}) {
  const keys = product.dimensions?.length
    ? product.dimensions.map((d) => d.name)
    : Object.keys(variant.options);
  return keys.map((key, index) => {
    const definition = product.dimensions?.find((d) => d.name === key);
    const value = variant.options[key];
    const choices =
      definition?.values ??
      Array.from(new Set(product.variants.map((v) => v.options[key]).filter((v): v is string => !!v)));
    const matches = new Map<string, Variant>();
    const scores = new Map<string, number>();
    for (const v of product.variants) {
      const option = v.options[key];
      if (!option || !keys.slice(0, index).every((k) => v.options[k] === variant.options[k])) continue;
      const score = keys.filter((k) => v.options[k] === variant.options[k]).length;
      if (score > (scores.get(option) ?? -1)) {
        scores.set(option, score);
        matches.set(option, v);
      }
    }
    return (
      <fieldset key={key}>
        <legend className="mb-2">
          <b>{key}</b> · {value}
        </legend>
        {definition?.display === 'Dropdown' ? (
          <select
            aria-label={key}
            value={value}
            onChange={(e) => {
              const v = matches.get(e.target.value);
              if (v) change(v);
            }}
          >
            {choices.map((option) => (
              <option key={option} disabled={!matches.has(option)}>
                {option}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex gap-2 flex-wrap">
            {choices.map((option) => {
              const next = matches.get(option);
              return (
                <button
                  type="button"
                  key={option}
                  className="option"
                  aria-pressed={value === option}
                  disabled={!next}
                  onClick={() => {
                    if (next) change(next);
                  }}
                >
                  {definition?.display === 'Swatches' && (
                    <span
                      className="choice-swatch"
                      style={{ backgroundColor: definition.colours[option] }}
                    />
                  )}
                  {option}
                </button>
              );
            })}
          </div>
        )}
      </fieldset>
    );
  });
}
