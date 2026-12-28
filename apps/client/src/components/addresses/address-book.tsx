import { friendlyError } from '@nivo/api-client';
import { type Address, addressLines } from '@nivo/types';
import { Button } from '@nivo/ui';
import { CheckCircle2, MapPin, Plus } from 'lucide-react';
import { useState } from 'react';
import { addressesApi } from '@/api/addresses.api';
import { AddressForm } from '@/components/addresses/address-form';
import type { AddressBookState } from '@/components/addresses/use-addresses';

export function AddressDetails({ address: a }: { address: Address }) {
  return (
    <span className="grid gap-1 min-w-0 text-left">
      <span className="flex items-center gap-2 flex-wrap">
        <b>
          {a.firstName} {a.lastName}
        </b>
        <span className="address-label">{a.kind}</span>
        {a.isDefault && <span className="text-accent text-xs font-bold">Default</span>}
      </span>
      {addressLines(a).map((line, i) => (
        <span className="muted" key={i === 0 ? 'street' : 'locality'}>
          {line}
        </span>
      ))}
      <span className="text-sm mt-1">+91 {a.phone}</span>
    </span>
  );
}
export function AddressStatus({ book }: { book: AddressBookState }) {
  if (book.error)
    return (
      <div role="alert">
        {book.error}{' '}
        <button className="link" type="button" onClick={book.reload}>
          Try again
        </button>
      </div>
    );
  return (
    <p className="muted" role="status">
      Loading addresses…
    </p>
  );
}

export function AddressBook({
  book,
  pin,
  checkout,
  done,
  busy,
  setBusy,
}: {
  book: AddressBookState;
  pin: string;
  checkout: boolean;
  done: () => void;
  busy: boolean;
  setBusy: (pending: boolean) => void;
}) {
  const [edit, setEdit] = useState<Address | 'new'>();
  const [remove, confirm] = useState('');
  const [error, fail] = useState('');
  const { entries, selected, select } = book;
  function show(value?: Address | 'new') {
    setEdit(value);
    confirm('');
    fail('');
  }
  async function change(
    request: () => ReturnType<typeof addressesApi.save>,
    action: 'save' | 'remove' | 'default',
  ) {
    if (busy) return;
    setBusy(true);
    fail('');
    try {
      const { id, entries: rows } = await request();
      const useNew =
        action === 'default' ||
        (action === 'save' && (checkout || rows.find((a) => a.id === id)?.isDefault));
      select(useNew ? id : (selected?.id ?? id), rows);
      show();
      if (checkout && action === 'save') done();
    } catch (e) {
      fail(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  if (book.loading || book.error) return <AddressStatus book={book} />;
  const current = edit === 'new' ? undefined : edit;
  if (edit || !entries.length)
    return (
      <div key={edit === 'new' ? 'new' : (current?.id ?? 'first')} className="grid gap-4">
        <h3>{current ? 'Edit address' : 'Add delivery address'}</h3>
        <AddressForm
          initial={current}
          first={!entries.length}
          pin={pin}
          busy={busy}
          cancel={entries.length ? () => show() : done}
          save={(data) => change(() => addressesApi.save(data, current), 'save')}
        />
        {error && <p role="alert">{error}</p>}
      </div>
    );
  return (
    <div className="grid gap-3">
      <button type="button" className="add-delivery" onClick={() => show('new')} disabled={busy}>
        <Plus size={18} />
        Add address
      </button>
      {entries.map((a) => {
        const active = selected?.id === a.id;
        const Icon = active ? CheckCircle2 : MapPin;
        return (
          <div className="delivery-card" data-selected={active} key={a.id}>
            <button
              type="button"
              className="flex gap-3 w-full"
              disabled={busy}
              aria-pressed={active}
              onClick={() => {
                select(a.id);
                done();
              }}
            >
              <Icon size={20} className="shrink-0 mt-0.5 text-accent" />
              <AddressDetails address={a} />
            </button>
            {remove === a.id ? (
              <div className="delivery-actions">
                <b>Delete this address?</b>
                <button type="button" disabled={busy} onClick={() => confirm('')}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="text-negative"
                  disabled={busy}
                  onClick={() => change(() => addressesApi.remove(a.id), 'remove')}
                >
                  Confirm delete
                </button>
              </div>
            ) : (
              <div className="delivery-actions">
                <button type="button" disabled={busy} onClick={() => show(a)}>
                  Edit
                </button>
                <button type="button" disabled={busy} onClick={() => confirm(a.id)}>
                  Delete
                </button>
                {!a.isDefault && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => change(() => addressesApi.makeDefault(a.id), 'default')}
                  >
                    Set as default
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      {error && <p role="alert">{error}</p>}
      <Button type="button" disabled={busy} onClick={done}>
        {checkout ? 'Deliver here' : 'Done'}
      </Button>
    </div>
  );
}
