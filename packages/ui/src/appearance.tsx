'use client';
import { Palette } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Dialog } from './primitives';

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

export function Appearance() {
  const [open, setOpen] = useState(false);
  const { mode, setMode, brand, setBrand, value, setValue } = useAppearance();
  return (
    <>
      <button type="button" aria-label="Appearance" onClick={() => setOpen(true)} className="icon">
        <Palette size={20} />
      </button>
      {open && (
        <Dialog title="Appearance" onClose={() => setOpen(false)}>
          <label>
            Mode
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              {modes.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="mt-4">
            Brand colour
            <select value={brand} onChange={(e) => setBrand(e.target.value)}>
              {brands.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {brand === 'Custom' && (
            <label className="mt-4">
              Custom colour
              <input type="color" value={value} onChange={(e) => setValue(e.target.value)} />
            </label>
          )}
        </Dialog>
      )}
    </>
  );
}
