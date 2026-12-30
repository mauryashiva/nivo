'use client';
import { artVersion, imageWidths } from '@nivo/types/display';
import { X } from 'lucide-react';
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react';

export function Brand() {
  return (
    <span className="brand">
      <svg aria-hidden="true" width="38" height="38" viewBox="0 0 40 40" fill="currentColor">
        <path d="M4 32V12a6 6 0 0 1 10-4l12 12V8a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v20a6 6 0 0 1-10 4L14 20v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
        <path d="M14 20 4 10v12l10 10Z" opacity=".2" fill="var(--ink)" />
      </svg>
      nivo
    </span>
  );
}
export function Button({ className = '', ...props }: ComponentProps<'button'>) {
  return <button type="button" className={`btn ${className}`} {...props} />;
}
const sizes = {
  thumb: '80px',
  card: '(min-width: 1200px) 260px, (min-width: 600px) 30vw, 46vw',
  detail: '(min-width: 900px) 560px, 94vw',
};
export function Photo({
  src,
  alt = '',
  className = '',
  priority = false,
  eager = false,
  size = 'thumb',
}: {
  src: string;
  alt?: string;
  className?: string;
  priority?: boolean;
  eager?: boolean;
  size?: keyof typeof sizes;
}) {
  const [failed, setFailed] = useState('');
  const responsive = /^\/api\/(admin\/)?files\/[a-f0-9-]+$/i.test(src) && failed !== src;
  const source = src.startsWith('/api/art/') ? `${src}?v=${artVersion}` : src;
  return (
    <img
      loading={priority || eager ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      width="324"
      height="324"
      alt={alt}
      className={`photo ${className}`}
      src={source}
      sizes={responsive ? sizes[size] : undefined}
      srcSet={
        responsive
          ? imageWidths.map((width) => `${source}?width=${width} ${width}w`).join(', ')
          : undefined
      }
      onError={responsive ? () => setFailed(src) : undefined}
    />
  );
}
export function LoadingRows() {
  return (
    <div role="status" className="grid gap-4 p-5">
      <span className="sr-only">Loading…</span>
      <div className="skeleton h-7 w-1/3" />
      <div className="skeleton h-14" />
      <div className="skeleton h-14" />
      <div className="skeleton h-14" />
    </div>
  );
}
export function Dialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="popup"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="mb-5 flex items-center justify-between">
        <h2>{title}</h2>
        <button type="button" className="icon" aria-label="Close" onClick={onClose}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
