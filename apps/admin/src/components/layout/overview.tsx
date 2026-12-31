import { catalogApi, friendlyError } from '@nivo/api-client';
import type { AdminSummary, Category, Order } from '@nivo/types';
import { adminPageSize, paymentLabel } from '@nivo/types/display';
import { money, useVersions } from '@nivo/ui';
import { ArrowUpRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApi } from '@/api/admin.api';
import { paymentsApi } from '@/api/payments.api';
import { sections } from '@/components/layout/navigation';
import { Pager } from '@/components/shared/pager';

export function Overview({ section }: { section: 'Dashboard' | 'Orders' | 'Categories' }) {
  const [summary, setSummary] = useState<AdminSummary>();
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const revisions = useVersions();
  const ordersVersion = section === 'Categories' ? undefined : revisions?.orders;
  const staffVersion = section === 'Dashboard' ? revisions?.staff : undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload on committed revisions
  useEffect(() => {
    let active = true;
    async function load() {
      if (section === 'Categories') {
        const result = await catalogApi.categories();
        if (active) setCategories(result);
      } else {
        const [data, receipts] = await Promise.all([adminApi.summary(), adminApi.orders(page)]);
        if (active) {
          setError('');
          setSummary(data);
          setOrders(receipts);
        }
      }
    }
    load().catch((e) => {
      if (active) setError(friendlyError(e));
    });
    return () => {
      active = false;
    };
  }, [section, page, ordersVersion, staffVersion, revisions?.catalog]);
  return (
    <>
      <div className="page-title">
        <h1>{section}</h1>
      </div>
      {error && <p role="alert">{error}</p>}
      {section === 'Categories' ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((c) => (
            <div className="panel p-5" key={c.id}>
              <h3>{c.name}</h3>
              <p className="muted">
                {categories.find((p) => p.id === c.parent)?.name ?? 'Top-level category'}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <>
          {section === 'Dashboard' && (
            <div className="summary">
              {(['Products', 'Categories', 'Orders', 'Users'] as const).map((name) => {
                const Icon = sections[name];
                return (
                  <a className="panel" href={`#${name}`} key={name}>
                    <span className="flex justify-between">
                      <Icon className="text-accent" />
                      <ArrowUpRight size={18} />
                    </span>
                    <strong>{summary?.[name.toLowerCase() as keyof AdminSummary] ?? '…'}</strong>
                    <span>{name === 'Users' ? 'Active admins' : name}</span>
                  </a>
                );
              })}
            </div>
          )}
          <div className="panel">
            <div className="flex justify-between items-center p-5">
              <h2 className="text-lg">{section === 'Dashboard' ? 'Recent orders' : 'Order history'}</h2>
              {section === 'Dashboard' && (
                <a href="#Orders" className="link">
                  View all
                </a>
              )}
            </div>
            {summary && !orders.length && (
              <p className="muted p-5 border-t border-line">No orders yet.</p>
            )}
            {orders.slice(0, section === 'Dashboard' ? 5 : adminPageSize).map((order) => (
              <details className="receipt" key={order.id}>
                <summary>
                  <b>#{order.id.slice(0, 8)}</b> · {new Date(order.created).toLocaleDateString('en-IN')}
                  <strong className="float-right">{money(order.total)}</strong>
                  <span className="block text-sm mt-1">
                    {order.mode === 'test' ? 'Test · ' : ''}
                    {paymentLabel[order.status]} · {order.fulfillment}
                  </span>
                </summary>
                {order.address && <p className="muted mt-3">{order.address}</p>}
                {order.mode !== 'test' &&
                  ['paid', 'cod'].includes(order.status) &&
                  order.fulfillment !== 'delivered' && (
                    <button
                      type="button"
                      disabled={busy}
                      className="link mt-3"
                      onClick={async () => {
                        const next =
                          order.fulfillment === 'received'
                            ? 'processing'
                            : order.fulfillment === 'processing'
                              ? 'shipped'
                              : 'delivered';
                        if (!window.confirm(`Mark order #${order.id.slice(0, 8)} as ${next}?`)) return;
                        setBusy(true);
                        setError('');
                        try {
                          await paymentsApi.advance(order);
                          setOrders(await adminApi.orders(page));
                        } catch (e) {
                          setError(friendlyError(e));
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {order.fulfillment === 'received'
                        ? 'Start processing'
                        : order.fulfillment === 'processing'
                          ? 'Mark shipped'
                          : 'Mark delivered'}
                    </button>
                  )}
                {order.items.map((item) => (
                  <div className="flex justify-between mt-3 muted" key={item.variantId}>
                    {item.variantId} × {item.quantity}
                    <span>{money(item.price * item.quantity)}</span>
                  </div>
                ))}
              </details>
            ))}
            {section === 'Orders' && (
              <Pager page={page} total={summary?.orders ?? 0} setPage={setPage} />
            )}
          </div>
        </>
      )}
    </>
  );
}
