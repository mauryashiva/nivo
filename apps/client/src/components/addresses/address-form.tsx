import {
  type Address,
  type AddressInput,
  addressInput,
  addressKinds,
  streetLine,
  streetMaxLength,
} from '@nivo/types';
import { Button, PhoneField, SearchSelect } from '@nivo/ui';
import { useState } from 'react';
import { PinField, usePin } from '@/components/addresses/pin-code';

type Props = {
  initial?: Address;
  pin: string;
  first: boolean;
  busy: boolean;
  save: (data: AddressInput) => void;
  cancel?: () => void;
};

export function AddressForm({ initial, pin, first, busy, save, cancel }: Props) {
  const lookup = usePin(initial?.pin ?? pin);
  const [choice, choose] = useState(initial ? JSON.stringify([initial.state, initial.district]) : '');
  const [error, fail] = useState('');
  const states = new Set(lookup.groups.map((group) => group.state));
  const options = lookup.groups.map(({ state, district }) => ({
    state,
    district,
    value: JSON.stringify([state, district]),
    label: states.size > 1 ? `${district} · ${state}` : district,
  }));
  const selected =
    options.find((o) => o.value === choice) ?? (options.length === 1 ? options[0] : undefined);
  const state = selected?.state ?? (states.size === 1 ? options[0]?.state : '');
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!selected) {
          fail('Choose a district for your PIN code.');
          return;
        }
        const values = Object.fromEntries(new FormData(e.currentTarget));
        const result = addressInput.safeParse({
          ...values,
          isDefault: first || !!initial?.isDefault || !!values.isDefault,
          pin: lookup.pin,
          district: selected.district,
          state: selected.state,
        });
        if (!result.success) {
          fail('Check the required fields and enter a valid Indian mobile number.');
          return;
        }
        fail('');
        save(result.data);
      }}
    >
      <fieldset className="delivery-form" disabled={busy}>
        <legend className="sr-only">{initial ? 'Edit delivery address' : 'New delivery address'}</legend>
        <label>
          First name
          <input
            name="firstName"
            autoComplete="given-name"
            defaultValue={initial?.firstName}
            maxLength={60}
            required
          />
        </label>
        <label>
          Last name
          <input
            name="lastName"
            autoComplete="family-name"
            defaultValue={initial?.lastName}
            maxLength={60}
            required
          />
        </label>
        <div className="full">
          <PhoneField phone={initial?.phone} />
        </div>
        <label className="full">
          Flat, House no., Building, Company, Apartment
          <input
            name="house"
            autoComplete="address-line1"
            defaultValue={initial?.house}
            maxLength={80}
            required
          />
        </label>
        <label className="full">
          Area, Street, Sector, Village
          <input
            name="street"
            autoComplete="address-line2"
            defaultValue={initial ? streetLine(initial) : ''}
            maxLength={streetMaxLength}
            required
          />
        </label>
        <label className="full">
          Landmark
          <input
            name="landmark"
            placeholder="Optional"
            defaultValue={initial?.landmark}
            maxLength={90}
          />
        </label>
        <div className="full">
          <PinField
            lookup={lookup}
            reset={() => {
              choose('');
              fail('');
            }}
          />
        </div>
        {options.length > 1 ? (
          <SearchSelect
            label="City / District"
            options={options}
            value={selected?.value ?? ''}
            placeholder="Select district"
            onChange={(value) => {
              choose(value);
              fail('');
            }}
          />
        ) : (
          <label>
            City / District
            <input readOnly placeholder="From PIN" value={selected?.district ?? ''} />
          </label>
        )}
        <label>
          State
          <input readOnly placeholder="From PIN" value={state ?? ''} />
        </label>
        <fieldset className="full">
          <legend className="text-sm font-bold mb-2">Address type</legend>
          <div className="flex flex-wrap gap-2">
            {addressKinds.map((kind) => (
              <label key={kind} className="address-kind">
                <input
                  type="radio"
                  name="kind"
                  value={kind}
                  defaultChecked={kind === (initial?.kind ?? 'Home')}
                />
                {kind}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="full address-default">
          <input
            type="checkbox"
            name="isDefault"
            defaultChecked={first || initial?.isDefault}
            disabled={first || initial?.isDefault}
          />
          Use as my default address
        </label>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-2">
        {cancel && (
          <Button type="button" className="ghost" disabled={busy} onClick={cancel}>
            Cancel
          </Button>
        )}
        <Button className="flex-1" type="submit" disabled={busy || !selected}>
          {busy ? 'Saving…' : 'Save address'}
        </Button>
      </div>
    </form>
  );
}
