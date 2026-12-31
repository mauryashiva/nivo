import { friendlyError } from '@nivo/api-client';
import type { Methods, Transaction } from '@nivo/types';
import { Button, Dialog, money, useVersions } from '@nivo/ui';
import { useEffect, useState } from 'react';
import { paymentsApi } from '@/api/payments.api';

export function PaymentSettings() {
  const [methods, set] = useState<Methods>();
  const [busy, saving] = useState(false);
  const [error, fail] = useState('');
  const methodsVersion = useVersions()?.methods;
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when checkout settings change
  useEffect(() => {
    let current = true;
    if (busy) return;
    paymentsApi
      .methods()
      .then((result) => {
        if (current) set(result);
      })
      .catch((e) => {
        if (current) fail(friendlyError(e));
      });
    return () => {
      current = false;
    };
  }, [methodsVersion, busy]);
  async function toggle(method: 'cod' | 'online') {
    if (!methods) return;
    const next = { ...methods, [method]: !methods[method] };
    saving(true);
    fail('');
    try {
      set(await paymentsApi.save(next.cod, next.online));
    } catch (e) {
      fail(friendlyError(e));
    } finally {
      saving(false);
    }
  }
  return (
    <section className="panel p-6 grid gap-4">
      <h2 className="text-lg">Payments</h2>
      {methods && (
        <>
          <p className="muted">
            Changes apply to new customer checkouts. Keep at least one method enabled.
          </p>
          <label className="check-field">
            <input
              type="checkbox"
              checked={methods.cod}
              disabled={busy || !methods.codAvailable}
              onChange={() => toggle('cod')}
            />
            Cash on delivery
          </label>
          <label className="check-field">
            <input
              type="checkbox"
              checked={methods.online}
              disabled={busy || !methods.onlineAvailable}
              onChange={() => toggle('online')}
            />
            Pay online ·{' '}
            {methods.mode ? (methods.mode === 'test' ? 'Test mode' : 'Live mode') : 'Disabled on server'}
          </label>
          {methods.mode === 'test' && (
            <p className="muted">Test payments do not collect money. Test orders cannot be shipped.</p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
function available(row: Transaction) {
  return (
    row.amount - row.refunds.reduce((total, r) => (r.status === 'failed' ? total : total + r.amount), 0)
  );
}
export function PaymentList({ refunds }: { refunds: boolean }) {
  const [items, show] = useState<Transaction[]>();
  const [page, move] = useState(1);
  const [version, refresh] = useState(0);
  const [selected, select] = useState<{ item: Transaction; id: string }>();
  const [busy, save] = useState(false);
  const [error, fail] = useState('');
  const versions = useVersions();
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload after a refund or manual refresh
  useEffect(() => {
    let current = true;
    fail('');

    paymentsApi
      .list(page, refunds)
      .then((result) => {
        if (current) show(result);
      })
      .catch((e) => {
        if (current) fail(friendlyError(e));
      });
    return () => {
      current = false;
    };
  }, [page, refunds, version, versions?.payments, versions?.orders]);
  const reload = () => refresh((v) => v + 1);
  return (
    <>
      <div className="page-title">
        <h1>{refunds ? 'Refunds' : 'Payments'}</h1>
        <Button className="ghost" onClick={reload}>
          Refresh
        </Button>
      </div>
      {error && !selected && <p role="alert">{error}</p>}
      <section className="panel">
        {!items?.length && !error && (
          <p className="muted p-6">
            {items
              ? refunds
                ? 'No refunds yet. Start a refund from Payments.'
                : 'No online payments yet. Pending checkouts appear in Orders.'
              : 'Loading…'}
          </p>
        )}
        {items?.map((item) => (
          <article className="p-5 grid gap-3 border-b border-line" key={item.id}>
            <div className="flex gap-3 flex-wrap items-center justify-between">
              <div>
                <b>
                  Order #{item.orderId.slice(0, 8)} · {money(item.amount)}
                </b>
                <p className="muted text-sm">
                  {new Date(item.created).toLocaleString('en-IN')} · {item.id}
                </p>
              </div>
              <strong className="capitalize">
                {item.mode === 'test' ? 'Test · ' : ''}
                {item.orderStatus === 'review'
                  ? 'Needs review'
                  : item.orderStatus === 'refunded'
                    ? 'Refunded'
                    : item.status}
              </strong>
            </div>
            {item.refunds.map((r) => (
              <p key={r.id} className="muted">
                Refund · {money(r.amount)} · {r.status} · {r.reference ?? r.id}
              </p>
            ))}
            {!refunds &&
              item.status === 'captured' &&
              ['paid', 'review'].includes(item.orderStatus) &&
              available(item) > 0 && (
                <Button
                  className="ghost justify-self-start"
                  onClick={() => {
                    fail('');
                    select({ item, id: crypto.randomUUID() });
                  }}
                >
                  Issue refund
                </Button>
              )}
          </article>
        ))}
      </section>
      <div className="flex gap-4 justify-end mt-4">
        {page > 1 && (
          <Button
            className="ghost"
            onClick={() => {
              show(undefined);
              move(page - 1);
            }}
          >
            Previous
          </Button>
        )}
        {items?.length === 20 && (
          <Button
            className="ghost"
            onClick={() => {
              show(undefined);
              move(page + 1);
            }}
          >
            Next
          </Button>
        )}
      </div>
      {selected && (
        <Dialog
          title="Issue refund"
          onClose={() => {
            if (!busy) {
              select(undefined);
              reload();
            }
          }}
        >
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              const amount = Math.round(Number(new FormData(e.currentTarget).get('amount')) * 100);
              save(true);
              fail('');
              try {
                await paymentsApi.refund({ amount, paymentId: selected.item.id, id: selected.id });
                select(undefined);
                reload();
              } catch (e) {
                fail(friendlyError(e));
              } finally {
                save(false);
              }
            }}
          >
            <p>
              Return funds to the original payment method for order #{selected.item.orderId.slice(0, 8)}.
              This action cannot be undone.
            </p>
            <label>
              Amount (₹)
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={available(selected.item) / 100}
                name="amount"
                defaultValue={available(selected.item) / 100}
                required
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <Button type="submit" disabled={busy}>
              {selected.item.mode === 'test' ? 'Confirm test refund' : 'Confirm refund'}
            </Button>
          </form>
        </Dialog>
      )}
    </>
  );
}
