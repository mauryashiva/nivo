'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import { carouselTiming } from '@/config/carousel';

type Slide = {
  id: string;
  title: string;
  render: (active: boolean, next: boolean) => ReactNode;
};
type Props = { label: string; slides: Slide[]; paused?: boolean; className?: string };
type Gesture = { pointer: number; x: number; y: number; dx: number; horizontal: boolean };

const translate = (pages: number, pixels = 0) => `translate3d(calc(${pages * 100}% + ${pixels}px),0,0)`;

export function Carousel({ label, slides, paused, className }: Props) {
  const count = slides.length;
  const multiple = count > 1;
  const track = useRef<HTMLElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const [index, setIndex] = useState(0);
  const [offset, setOffset] = useState(0);
  const [touching, setTouching] = useState(false);
  const [hover, setHover] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [visible, setVisible] = useState(false);
  const [manual, setManual] = useState(false);
  const activeId = slides[index]?.id;
  const content = useMemo(
    () => slides.map((s, i) => s.render(i === index, i === (index + 1) % count)),
    [slides, index, count],
  );
  const wrap = (i: number) => (i + count) % count;
  const running =
    multiple && visible && !paused && !stopped && !reduced && !touching && !hover && !keyboard;
  const delay = manual ? carouselTiming.afterInteraction : carouselTiming.interval;

  useEffect(() => {
    const node = track.current;
    if (!multiple || !node) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const preference = () => setReduced(motion.matches);
    let onscreen = false;
    const visibility = () => setVisible(onscreen && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      onscreen = !!entry?.isIntersecting;
      visibility();
    });
    observer.observe(node);
    preference();
    motion.addEventListener('change', preference);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      observer.disconnect();
      motion.removeEventListener('change', preference);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [multiple]);

  // Animate only the outgoing and incoming panels so wrapping never crosses the other slides.
  function move(target: number, direction: number, dx = 0, automatic = false) {
    const panels = track.current?.children;
    if (!panels) return;
    const animate = (i: number, start: number, end: number) => {
      const panel = panels[i];
      if (!panel) return;
      for (const animation of panel.getAnimations()) animation.cancel();
      if (!reduced)
        panel.animate([{ transform: translate(start, dx) }, { transform: translate(end) }], {
          duration: carouselTiming.transition,
          easing: 'cubic-bezier(.22,.68,.26,1)',
        });
    };
    if (target !== index) {
      animate(index, 0, -direction);
      animate(target, direction, 0);
      setIndex(target);
    } else if (dx) {
      animate(index, 0, 0);
      animate(wrap(index + direction), direction, direction);
    }
    setManual(!automatic);
    setOffset(0);
  }

  const advance = useEffectEvent(() => {
    if (running) move(wrap(index + 1), 1, 0, true);
  });
  useEffect(() => {
    if (!running || !activeId) return;
    const timer = window.setTimeout(advance, delay);
    return () => window.clearTimeout(timer);
  }, [running, delay, activeId]);

  function start(e: PointerEvent<HTMLElement>) {
    if (!multiple || !e.isPrimary || e.button !== 0) return;
    suppressClick.current = false;
    gesture.current = { pointer: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, horizontal: false };
    setTouching(true);
    // Keep ordinary taps targeted at the link, even on touch screens.
    (e.target as Element).setPointerCapture(e.pointerId);
  }
  function drag(e: PointerEvent<HTMLElement>) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    const dx = e.clientX - g.x;
    if (!g.horizontal) {
      const dy = e.clientY - g.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        gesture.current = null;
        setTouching(false);
        return;
      }
      g.horizontal = true;
      suppressClick.current = true;
      for (const panel of Array.from(e.currentTarget.children)) {
        for (const animation of panel.getAnimations()) animation.cancel();
      }
    }
    const width = e.currentTarget.clientWidth;
    g.dx = Math.max(-width, Math.min(dx, width));
    setOffset(g.dx);
  }
  function finish(e: PointerEvent<HTMLElement>) {
    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    gesture.current = null;
    setTouching(false);
    if (!g.horizontal) return;
    const direction = g.dx < 0 ? 1 : -1;
    const threshold = Math.min(80, e.currentTarget.clientWidth * 0.14);
    const commit = e.type === 'pointerup' && Math.abs(g.dx) >= threshold;
    move(commit ? wrap(index + direction) : index, direction, g.dx);
  }

  const side = offset < 0 ? 1 : -1;
  return (
    <section
      className={className}
      aria-roledescription="carousel"
      aria-label={label}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setHover(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') setHover(false);
      }}
      onFocus={(e) => setKeyboard(e.target.matches(':focus-visible'))}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setKeyboard(false);
      }}
      onKeyDown={(e) => {
        if (!multiple || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
        e.preventDefault();
        const direction = e.key === 'ArrowRight' ? 1 : -1;
        const target = wrap(index + direction);
        e.currentTarget
          .querySelectorAll<HTMLButtonElement>('.dots button')
          [target]?.focus({ preventScroll: true });
        move(target, direction);
      }}
    >
      <section
        aria-label="Slides"
        ref={track}
        className="carousel-track"
        onPointerDown={start}
        onPointerMove={drag}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          if (suppressClick.current && e.detail > 0) {
            e.preventDefault();
            e.stopPropagation();
            suppressClick.current = false;
          }
        }}
      >
        {slides.map((slide, i) => {
          const active = i === index;
          const adjacent = offset !== 0 && i === wrap(index + side);
          return (
            <article
              key={slide.id}
              className="carousel-panel"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${count}`}
              aria-hidden={!active}
              inert={!active}
              style={{
                transform: active
                  ? translate(0, offset)
                  : adjacent
                    ? translate(side, offset)
                    : translate(1),
              }}
            >
              {content[i]}
            </article>
          );
        })}
      </section>
      {multiple && (
        <>
          <div className="dots">
            {slides.map((slide, i) => {
              const active = i === index;
              const playback = active && !reduced;
              const action = playback
                ? stopped
                  ? 'Play slideshow'
                  : 'Pause slideshow'
                : `Show ${slide.title}`;
              return (
                <button
                  type="button"
                  key={slide.id}
                  aria-label={action}
                  title={action}
                  aria-current={active}
                  onClick={() => {
                    if (playback) setStopped((value) => !value);
                    else if (!active) move(i, i === wrap(index - 1) && count > 2 ? -1 : 1);
                  }}
                >
                  <span>{running && active && <i style={{ animationDuration: `${delay}ms` }} />}</span>
                </button>
              );
            })}
          </div>
          <div className="arrows">
            {[-1, 1].map((direction) => (
              <button
                type="button"
                key={direction}
                className="icon"
                aria-label={direction < 0 ? 'Previous slide' : 'Next slide'}
                onClick={() => move(wrap(index + direction), direction)}
              >
                {direction === 1 ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
              </button>
            ))}
          </div>
          <span className="sr-only" aria-live="polite">
            {manual ? slides[index]?.title : ''}
          </span>
        </>
      )}
    </section>
  );
}
