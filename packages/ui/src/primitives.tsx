'use client';
import { X } from 'lucide-react';
import { type ComponentProps, type ReactNode, useEffect, useRef } from 'react';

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
export function Photo({
  src,
  alt = '',
  className = '',
}: {
  src: string;
  alt?: string;
  className?: string;
}) {
  return (
    <img loading="lazy" width="324" height="324" alt={alt} className={`photo ${className}`} src={src} />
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
