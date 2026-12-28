'use client';
import { Check, ChevronDown, Layers, Moon, Pipette, Search, Sun } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { matchesSearch } from './matches-search';

export const modes = ['Default', 'Light', 'Dark'] as const;
export const brands = ['Indigo', 'Teal', 'Plum', 'Custom'] as const;
export function useAppearance() {
  const [mode, setMode] = useState('Default');
  const [brand, setBrand] = useState('Indigo');
  const [value, setValue] = useState('');
  useEffect(() => {
    setMode(localStorage.getItem('mode') || 'Default');
    setBrand(localStorage.getItem('brand') || 'Indigo');
    setValue(
      localStorage.getItem('colour') ||
        getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(),
    );
  }, []);
  useEffect(() => {
    if (!value) return;
    const root = document.documentElement;
    root.dataset.mode = mode;
    root.dataset.brand = brand;
    root.style.setProperty('--custom', value);
    localStorage.setItem('mode', mode);
    localStorage.setItem('brand', brand);
    localStorage.setItem('colour', value);
  }, [brand, mode, value]);
  return { mode, setMode, brand, setBrand, value, setValue };
}

const modeIcons = { Default: Layers, Light: Sun, Dark: Moon };
type Setting = 'Mode' | 'Brand colour';

function SymbolForOption({ option }: { option: string }) {
  const Icon = Object.hasOwn(modeIcons, option) ? modeIcons[option as keyof typeof modeIcons] : null;
  if (Icon) return <Icon size={18} />;
  return <span aria-hidden="true" className="colour-dot" data-colour={option} />;
}

export function ThemeControls() {
  const { mode, setMode, brand, setBrand, value, setValue } = useAppearance();
  const [open, setOpen] = useState<Setting>();
  const [query, search] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const prefix = useId();
  const close = useCallback(() => {
    trigger.current?.focus();
    setOpen(undefined);
  }, []);
  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(undefined);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') close();
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, close]);

  function control(
    label: Setting,
    current: string,
    options: readonly string[],
    select: (option: string) => void,
  ) {
    const expanded = open === label;
    const results = options.filter((option) => matchesSearch(option, query));
    const id = prefix + (label === 'Mode' ? '-mode' : '-brand');
    return (
      <div className="theme-control">
        <button
          type="button"
          className="theme-trigger"
          aria-label={`${label}, ${current}`}
          title={label}
          aria-expanded={expanded}
          aria-controls={expanded ? id : undefined}
          onClick={(event) => {
            trigger.current = event.currentTarget;
            search('');
            setOpen(expanded ? undefined : label);
          }}
        >
          <SymbolForOption option={current} />
          <span className="theme-value">{current}</span>
          <ChevronDown size={15} className="theme-chevron" />
        </button>
        {expanded && (
          <fieldset className="theme-options panel" id={id}>
            <legend className="sr-only">{label}</legend>
            <span className="theme-label" aria-hidden="true">
              {label}
            </span>
            <div className="picker-search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                placeholder="Search…"
                aria-label={`Search ${label.toLowerCase()}`}
                value={query}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && results[0]) {
                    select(results[0]);
                    if (results[0] !== 'Custom') close();
                  }
                }}
              />
            </div>
            <div className="picker-options">
              {results.map((option) => (
                <button
                  type="button"
                  key={option}
                  aria-pressed={option === current}
                  onClick={() => {
                    select(option);
                    if (option !== 'Custom') close();
                  }}
                >
                  {option === 'Custom' ? <Pipette size={18} /> : <SymbolForOption option={option} />}
                  {option}
                  {option === current && <Check size={16} className="ml-auto" />}
                </button>
              ))}
              {!results.length && (
                <p className="picker-empty" role="status">
                  No results found
                </p>
              )}
            </div>
            {label === 'Brand colour' && brand === 'Custom' && (
              <label className="custom-swatch">
                <input
                  type="color"
                  aria-label="Custom colour"
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                />
                {value.toUpperCase()}
              </label>
            )}
          </fieldset>
        )}
      </div>
    );
  }
  return (
    <div className="theme-controls" ref={root}>
      {control('Mode', mode, modes, setMode)}
      {control('Brand colour', brand, brands, setBrand)}
    </div>
  );
}
