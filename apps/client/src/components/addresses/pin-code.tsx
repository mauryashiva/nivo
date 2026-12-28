import { friendlyError } from '@nivo/api-client';
import { type PostalDistrict, pinCode } from '@nivo/types';
import { Button } from '@nivo/ui';
import { useEffect, useState } from 'react';
import { addressesApi } from '@/api/addresses.api';

export function usePin(initial: string) {
  const [pin, setPin] = useState(initial);
  const [result, setResult] = useState<{ pin: string; groups?: PostalDistrict[]; error?: string }>();
  const [attempt, retry] = useState(0);
  const valid = pinCode.safeParse(pin).success;
  useEffect(() => {
    if (!valid) return;
    if (attempt) setResult(undefined);
    let active = true;
    addressesApi
      .lookup(pin)
      .then((groups) => {
        if (active) setResult({ pin, groups });
      })
      .catch((e) => {
        if (active) setResult({ pin, error: friendlyError(e) });
      });
    return () => {
      active = false;
    };
  }, [pin, valid, attempt]);
  const current = result?.pin === pin ? result : undefined;
  const error = pin.length === 6 && !valid ? 'PIN code must start with 1–9.' : current?.error;
  return {
    pin,
    setPin,
    groups: current?.groups ?? [],
    error,
    loading: valid && !current,
    reload: () => retry((n) => n + 1),
  };
}
export function PinField({ lookup, reset }: { lookup: ReturnType<typeof usePin>; reset?: () => void }) {
  return (
    <div className="grid gap-1">
      <label>
        PIN code
        <input
          value={lookup.pin}
          onChange={(e) => {
            lookup.setPin(e.target.value.replace(/\D/g, ''));
            reset?.();
          }}
          autoComplete="postal-code"
          inputMode="numeric"
          pattern="[1-9][0-9]{5}"
          maxLength={6}
          placeholder="6 digits"
          required
        />
      </label>
      {lookup.loading && <small role="status">Checking PIN code…</small>}
      {lookup.error && (
        <span role="alert" className="text-sm">
          {lookup.error}{' '}
          <button type="button" className="link" onClick={lookup.reload}>
            Retry
          </button>
        </span>
      )}
    </div>
  );
}
export function GuestPin({ initial, save }: { initial: string; save: (pin: string) => void }) {
  const lookup = usePin(initial);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (lookup.groups.length) save(lookup.pin);
      }}
    >
      <PinField lookup={lookup} />
      {lookup.groups.length > 0 && (
        <p className="muted">{lookup.groups.map((g) => [g.district, g.state].join(', ')).join(' · ')}</p>
      )}
      <Button type="submit" disabled={!lookup.groups.length}>
        Save postcode
      </Button>
    </form>
  );
}
