'use client';

import { Check, ChevronDown, Search } from 'lucide-react';
import { type KeyboardEvent, useId, useLayoutEffect, useRef, useState } from 'react';

type Choice = { value: string; label: string };
type SelectProps = {
  label: string;
  value: string;
  options: Choice[];
  onChange: (value: string) => void;
  compact?: boolean;
  editable?: boolean;
  placeholder?: string;
};

export function matchesSearch(label: string, query: string) {
  const text = label.toLowerCase();
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

export function SearchSelect({
  label,
  value,
  options,
  onChange,
  compact,
  editable,
  placeholder,
}: SelectProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(-1);
  const title = options.find((option) => option.value === value)?.label ?? placeholder ?? label;
  const results = open ? options.filter((option) => matchesSearch(option.label, query)) : [];
  const selected = results[active];
  const list = `${id}-list`;

  function filter(text: string) {
    panel.current?.querySelector('[role=listbox]')?.scrollTo(0, 0);
    setQuery(text);
    setActive(-1);
  }
  function expand(text = '') {
    filter(text);
    setOpen(true);
  }
  function close() {
    setOpen(false);
    field.current?.querySelector<HTMLElement>('[role=combobox]')?.focus({ preventScroll: true });
  }
  function choose(option: Choice) {
    close();
    onChange(option.value);
  }
  function keys(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    const { key } = event;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      if (!open) expand();
      const count = open ? results.length : options.length;
      if (count)
        setActive((i) =>
          key === 'ArrowDown' ? Math.min(i + 1, count - 1) : i < 0 ? count - 1 : Math.max(i - 1, 0),
        );
    } else if (open && key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (open && key === 'Enter') {
      event.preventDefault();
      if (selected) choose(selected);
      else if (editable) close();
      else if (results[0]) choose(results[0]);
    }
  }

  useLayoutEffect(() => {
    const menu = panel.current;
    const anchor = field.current;
    if (!open || !menu || !anchor) return;
    // The top layer escapes clipped cards and keeps the menu inside a modal's focus scope.
    menu.showPopover?.();
    const viewport = window.visualViewport;
    function position() {
      if (!menu || !anchor) return;
      const box = anchor.getBoundingClientRect();
      const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight);
      const right = document.documentElement.clientWidth - 10;
      const width = Math.min(Math.max(box.width, 245), right - 10);
      menu.style.width = `${width}px`;
      menu.style.left = `${Math.max(10, Math.min(box.left, right - width))}px`;
      menu.style.top = `${box.bottom + 6}px`;
      menu.style.maxHeight = `${Math.max(0, bottom - box.bottom - 16)}px`;
    }
    function reveal() {
      if (!anchor || !menu) return;
      menu.style.maxHeight = '';
      const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight);
      const needed = menu.scrollHeight + 20;
      if (anchor.getBoundingClientRect().bottom + needed > bottom) {
        anchor.scrollIntoView({ block: 'center', behavior: 'instant' });
        // On phones the keyboard can reduce the visual viewport alone.
        const box = anchor.getBoundingClientRect();
        const remaining = box.bottom + needed - bottom;
        const spaceAbove = box.top - (viewport?.offsetTop ?? 0) - 8;
        if (remaining > 0 && spaceAbove > 0 && !anchor.closest('dialog'))
          window.scrollBy({ top: Math.min(remaining, spaceAbove), behavior: 'instant' });
      }
      position();
    }
    function dismiss(event: Event) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    reveal();
    menu.querySelector('input')?.focus({ preventScroll: true });
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('scroll', position, true);
    window.addEventListener('resize', reveal);
    viewport?.addEventListener('resize', reveal);
    viewport?.addEventListener('scroll', position);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', reveal);
      viewport?.removeEventListener('resize', reveal);
      viewport?.removeEventListener('scroll', position);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (active >= 0)
      panel.current
        ?.querySelector('[role=listbox]')
        ?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const control = {
    id,
    role: 'combobox',
    'aria-label': label,
    'aria-expanded': open,
    'aria-controls': open ? list : undefined,
    'aria-activedescendant': selected ? `${id}-${active}` : undefined,
    onKeyDown: keys,
  };
  return (
    <div ref={root} className={compact ? 'picker picker-compact' : 'picker'}>
      {!compact && <label htmlFor={id}>{label}</label>}
      <div ref={field} className="picker-field">
        {editable ? (
          <input
            {...control}
            autoComplete="off"
            aria-autocomplete="list"
            value={value}
            maxLength={90}
            placeholder={placeholder}
            onClick={() => expand()}
            onChange={(event) => {
              const text = event.target.value;
              onChange(text);
              expand(text);
            }}
          />
        ) : (
          <button {...control} type="button" title={title} onClick={() => (open ? close() : expand())}>
            <span>{title}</span>
          </button>
        )}
        <ChevronDown size={17} aria-hidden="true" />
      </div>
      {open && (
        <div ref={panel} popover="manual" className="picker-panel">
          {!editable && (
            <div className="picker-search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                aria-label={`Search ${label.toLowerCase()}`}
                placeholder="Search…"
                autoComplete="off"
                aria-controls={list}
                aria-activedescendant={control['aria-activedescendant']}
                value={query}
                onChange={(event) => filter(event.target.value)}
                onKeyDown={keys}
              />
            </div>
          )}
          <div role="listbox" aria-label={label} id={list} className="picker-options">
            {results.map((option, index) => (
              <button
                type="button"
                tabIndex={-1}
                role="option"
                key={option.value}
                id={`${id}-${index}`}
                title={option.label}
                aria-selected={option.value === value}
                data-active={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >
                <span>{option.label}</span>
                {option.value === value && <Check size={17} aria-hidden="true" />}
              </button>
            ))}
          </div>
          {!results.length && (
            <p role="status" className="picker-empty">
              {editable ? 'Enter a new brand name' : 'No results found'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
