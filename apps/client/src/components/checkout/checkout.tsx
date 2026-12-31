import { friendlyError } from '@nivo/api-client';
import type { OrderRequest } from '@nivo/types';
import { Button, money } from '@nivo/ui';
import { Banknote, CreditCard, LockKeyhole } from 'lucide-react';
import { useEffect, useState } from 'react';
import { paymentsApi } from '@/api/payments.api';
import { AddressDetails, AddressStatus } from '@/components/addresses/address-book';
import type { AddressBookState } from '@/components/addresses/use-addresses';
import { helpPaths } from '@/lib/help';
import type { Line } from '@/types/store';

export function Checkout({
  methodsVersion,
  lines,
  book,
  manage,
  demo,
  busy,
  submit,
}: {
  methodsVersion?: string;
  lines: Line[];
  book: AddressBookState;
  manage: () => void;
  demo: boolean;
  busy: boolean;
  submit: (address: OrderRequest['address'], online: boolean) => void;
}) {
  const [methods, setMethods] = useState<Awaited<ReturnType<typeof paymentsApi.methods>>>();
  const [online, select] = useState(false);
  const [error, fail] = useState('');
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when payment availability changes
  useEffect(() => {
    let active = true;
    paymentsApi
      .methods()
      .then((result) => {
        if (active) {
          setMethods(result);
          select((previous) => result.online && (previous || !result.cod));
        }
      })
      .catch((e) => {
        if (active) fail(friendlyError(e));
      });
    return () => {
      active = false;
    };
  }, [methodsVersion]);
  const { selected } = book;
  const total = lines.reduce((sum, l) => sum + l.quantity * l.variant.price, 0);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (selected && methods && (online ? methods.online : methods.cod))
          submit({ id: selected.id, revision: selected.revision }, online);
      }}
    >
      <div className="flex items-center justify-between">
        <h3>Delivery address</h3>
        {selected && (
          <button type="button" className="link" disabled={busy} onClick={manage}>
            Change
          </button>
        )}
      </div>
      {book.loading || book.error ? (
        <AddressStatus book={book} />
      ) : selected ? (
        <div className="delivery-card">
          <AddressDetails address={selected} />
        </div>
      ) : (
        <button type="button" className="add-delivery" onClick={manage}>
          Add delivery address
        </button>
      )}
      <div className="grid gap-2">
        <h3>Order summary</h3>
        {lines.map((line) => (
          <div key={line.variant.id} className="flex gap-3 justify-between text-sm">
            <span>
              {line.name} × {line.quantity}
              <small className="block muted">{Object.values(line.variant.options).join(' · ')}</small>
            </span>
            <b>{money(line.variant.price * line.quantity)}</b>
          </div>
        ))}
      </div>
      {methods ? (
        <fieldset className="grid gap-2" disabled={busy}>
          <legend className="font-bold mb-2">Payment method</legend>
          {methods.online && (
            <label className="pay-choice">
              <CreditCard size={21} />
              <span>
                Pay online {methods.mode === 'test' && '· Test mode'}
                <small>UPI, cards and net banking</small>
              </span>
              <input type="radio" name="method" checked={online} onChange={() => select(true)} />
            </label>
          )}
          {methods.cod && (
            <label className="pay-choice">
              <Banknote size={21} />
              <span>
                Cash on delivery<small>Pay when your order arrives</small>
              </span>
              <input type="radio" name="method" checked={!online} onChange={() => select(false)} />
            </label>
          )}
          {!methods.online && !methods.cod && <p role="alert">No payment methods available.</p>}
        </fieldset>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : (
        <p>Loading payment methods…</p>
      )}
      {(demo || (online && methods?.mode === 'test')) && (
        <p className="muted text-sm">Test order only. No real payment or delivery.</p>
      )}
      <nav
        aria-label="Shopping policies (open in a new tab)"
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-accent"
      >
        {(
          [
            ['Shipping', helpPaths.shipping],
            ['Cancellations & refunds', helpPaths.returns],
            ['Terms', helpPaths.terms],
            ['Privacy', helpPaths.privacy],
          ] as const
        ).map(([title, href]) => (
          <a
            key={href}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="py-1 hover:underline"
          >
            {title}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ))}
      </nav>
      <Button type="submit" disabled={busy || !selected || !(methods?.cod || methods?.online)}>
        {online && <LockKeyhole size={16} />}
        {busy ? 'Processing…' : online ? 'Pay now' : 'Place order'} · {money(total)}
      </Button>
    </form>
  );
}
