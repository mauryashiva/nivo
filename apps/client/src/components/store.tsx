'use client';
import { friendlyError, ordersApi } from '@nivo/api-client';
import type { Order, OrderRequest, PaymentSession, Product, ProductCard } from '@nivo/types';
import { paymentLabel } from '@nivo/types/display';
import {
  Button,
  Dialog,
  LoadingRows,
  Login,
  money,
  Photo,
  useAccount,
  useLiveConnection,
} from '@nivo/ui';
import { ArrowRight, CheckCircle2, Minus, Plus, Trash2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { paymentsApi } from '@/api/payments.api';
import { refreshProducts } from '@/api/shopping.api';
import { useAddresses } from '@/components/addresses/use-addresses';
import { Hero } from '@/components/home/hero';
import { Header } from '@/components/layout/header';
import { Card, Categories, Details } from '@/components/product/products';
import { browse } from '@/lib/shop';
import type { Line, Panel, Shopping, StoreProps } from '@/types/store';

const AddressBook = dynamic(
  () => import('@/components/addresses/address-book').then((m) => m.AddressBook),
  { loading: LoadingRows },
);
const Checkout = dynamic(() => import('@/components/checkout/checkout').then((m) => m.Checkout), {
  loading: LoadingRows,
});
const GuestPin = dynamic(() => import('@/components/addresses/pin-code').then((m) => m.GuestPin), {
  loading: LoadingRows,
});

const titles = {
  account: 'Your account',
  addresses: 'My addresses',
  categories: 'All categories',
  bag: 'Shopping bag',
  wishlist: 'Wishlist',
  location: 'Delivery postcode',
  checkout: 'Checkout',
  payment: 'Online payment',
  receipt: 'Order placed',
};
const initial: Shopping = { bag: [], saved: [], pin: '' };

export function Store({ catalog, product, filter, variant }: StoreProps) {
  const router = useRouter();
  const { session, setUser, error: authError, logout } = useAccount();
  const [panel, open] = useState<Panel | null>(null);
  const book = useAddresses(session?.user?.id);
  const [returnTo, backTo] = useState<'checkout' | 'account' | null>(null);
  function addresses(from: 'checkout' | 'account' | null) {
    backTo(from);
    open('addresses');
  }
  const [shop, setShop] = useState(initial);
  const [orders, setOrders] = useState<Order[]>([]);
  const [receipt, setReceipt] = useState<Order>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const orderKey = useRef('');
  const destination = useRef('');
  const [paying, setPaying] = useState(false);
  const [pending, setPending] = useState<Order>();
  const checkoutBag = useRef(false);
  const [direct, buyDirect] = useState<Line>();
  const versions = useLiveConnection('store', session ? (session.user?.id ?? 'guest') : undefined);
  useEffect(() => {
    // Wait for open dialogs to close before replacing server-rendered product data.
    if (!panel && catalog.version && versions?.catalog && versions.catalog !== catalog.version)
      router.refresh();
  }, [catalog.version, versions?.catalog, panel, router]);
  const { bag, saved, pin } = shop;
  const [checking, setChecking] = useState(false);
  const listIds =
    panel === 'bag' ? bag.map((x) => x.productId) : panel === 'wishlist' ? saved.map((x) => x.id) : [];
  const lookup = JSON.stringify(listIds);
  // biome-ignore lint/correctness/useExhaustiveDependencies: update open bags and wishlists on inventory changes
  useEffect(() => {
    if (lookup === '[]') {
      setChecking(false);
      return;
    }
    let cancelled = false;
    setChecking(true);
    refreshProducts(JSON.parse(lookup), () => cancelled)
      .then((current) => {
        if (cancelled) return;
        setShop((old) => ({
          ...old,
          bag: old.bag.map((line) => {
            if (!current.has(line.productId)) return line;
            const product = current.get(line.productId);
            const variant = product?.variants.find((v) => v.id === line.variant.id);
            if (!product || !variant)
              return { ...line, variant: { ...line.variant, stock: 0, image: '' } };
            return { ...line, name: product.name, variant };
          }),
          saved: old.saved.map((item) => {
            if (!current.has(item.id)) return item;
            const product = current.get(item.id);
            const variant = product?.variants[0];
            return product && variant
              ? { ...item, name: product.name, image: variant.image, price: variant.price }
              : { ...item, image: '' };
          }),
        }));
      })
      .catch((e) => {
        if (!cancelled) setError(friendlyError(e));
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lookup, versions?.catalog]);
  const { products, categories, total } = catalog;
  const category = categories.find((c) => c.id === (product?.category ?? filter.category));
  const home = !product && !Object.values(filter).some(Boolean);
  const page = Number(filter.page) || 1;
  const subtotal = bag.reduce((sum, x) => sum + x.quantity * x.variant.price, 0);
  useEffect(() => {
    try {
      const value = localStorage.getItem('shopping');
      if (value) setShop(JSON.parse(value));
    } catch {
      localStorage.removeItem('shopping');
    }
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: clear messages only on panel navigation
  useEffect(() => setError(''), [panel]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: refresh the active customer's order history
  useEffect(() => {
    if (panel === 'account' && session?.user) {
      const current = session.user;
      let canceled = false;
      ordersApi
        .history()
        .then((rows) => {
          if (!canceled && current) setOrders(rows);
        })
        .catch((e) => {
          if (!canceled) setError(friendlyError(e));
        });
      return () => {
        canceled = true;
      };
    }
  }, [panel, session, versions?.orders]);
  function update(changes: Partial<Shopping>) {
    const next = { ...shop, ...changes };
    setShop(next);
    localStorage.setItem('shopping', JSON.stringify(next));
    orderKey.current = '';
  }
  function favorite(p: Product | ProductCard) {
    const included = saved.some((x) => x.id === p.id);
    const v = 'variants' in p ? p.variants[0] : p;
    return {
      saved: included,
      save: () => {
        if (v)
          update({
            saved: included
              ? saved.filter((x) => x.id !== p.id)
              : [...saved, { id: p.id, image: v.image, name: p.name, price: v.price }],
          });
      },
    };
  }
  function quantity(id: string, n: number) {
    update({
      bag: bag
        .map((x) => (x.variant.id === id ? { ...x, quantity: n } : x))
        .filter((x) => x.quantity > 0),
    });
  }

  function complete(order: Order) {
    setReceipt(order);
    if (checkoutBag.current) update({ bag: [] });
    checkoutBag.current = false;
    buyDirect(undefined);
    setPending(undefined);
    orderKey.current = '';
    open('receipt');
    router.refresh();
  }
  const paymentConfirmed = useEffectEvent((order: Order) => {
    if (busy || panel !== 'payment' || pending?.id !== order.id) return;
    setError('');
    if (order.status === 'paid') complete(order);
    else setPending(order);
  });
  const waitingFor =
    panel === 'payment' && !busy && pending?.status === 'pending' ? pending.id : undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: also check for webhook confirmation after checkout closes
  useEffect(() => {
    if (!waitingFor || !session?.user) return;
    let current = true;
    ordersApi
      .history()
      .then((rows) => {
        const order = rows.find((row) => row.id === waitingFor);
        if (current && order && order.status !== 'pending') paymentConfirmed(order);
      })
      .catch(() => {
        /* Keep the manual retry available when the network is down. */
      });
    return () => {
      current = false;
    };
  }, [waitingFor, versions?.orders, session?.user]);
  async function onlinePayment(start: () => Promise<PaymentSession>) {
    setBusy(true);
    setError('');
    try {
      let result = await start();
      setPending(result.order);
      open('payment');
      if (result.checkout && result.order.status === 'pending') {
        setPaying(true);
        // Release the native modal top layer before the provider opens its secure iframe.
        await new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        );
        const { openPayment } = await import('@/lib/payments');
        const proof = await openPayment(result, session?.user?.email ?? '');
        setPaying(false);
        if (!proof) return;
        result = await paymentsApi.verify(result.order.id, proof);
        setPending(result.order);
      }
      if (result.order.status === 'paid') complete(result.order);
      else if (result.order.status === 'pending')
        setError('Payment not yet confirmed. Check status before trying again.');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setPaying(false);
      setBusy(false);
    }
  }
  async function checkout(address: OrderRequest['address'], online: boolean) {
    if (busy) return;
    const target = JSON.stringify([address, online]);
    if (destination.current !== target) orderKey.current = '';
    destination.current = target;
    if (!orderKey.current) orderKey.current = crypto.randomUUID();
    checkoutBag.current = !direct;
    const input = {
      key: orderKey.current,
      address,
      items: (direct ? [direct] : bag).map(({ variant, quantity }) => ({
        variantId: variant.id,
        price: variant.price,
        quantity,
      })),
    };
    if (online) return onlinePayment(() => paymentsApi.start(input));
    setBusy(true);
    setError('');
    try {
      complete(await ordersApi.create(input));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  const rows = products.filter((x) => x.id !== product?.id);
  const heading = product
    ? 'You may also like'
    : home
      ? 'Today’s deals'
      : category?.name ||
        (filter.q ? `Results for “${filter.q}”` : filter.deals ? 'Today’s deals' : 'All products');
  return (
    <>
      <Header
        categories={categories}
        open={(p) => (p === 'location' && session?.user ? addresses(null) : open(p))}
        query={filter.q ?? ''}
        pin={book.selected?.pin ?? pin}
        count={bag.reduce((n, x) => n + x.quantity, 0)}
        loggedIn={!!session?.user}
      />
      <main className="wrap store-main">
        {home && (
          <>
            <Hero products={products} paused={!!panel} />
            <section className="shelf">
              <div className="section-heading">
                <h2>Shop by category</h2>
                <button type="button" onClick={() => open('categories')} className="link">
                  View all <ArrowRight size={16} />
                </button>
              </div>
              <Categories categories={categories.filter((c) => !c.parent).slice(0, 8)} />
            </section>
          </>
        )}
        {product && (
          <Details
            product={product}
            variant={variant}
            category={category}
            {...favorite(product)}
            buy={(v) => {
              orderKey.current = '';
              buyDirect({ productId: product.id, name: product.name, variant: v, quantity: 1 });
              open('checkout');
            }}
            add={(v) => {
              const line = bag.find((x) => x.variant.id === v.id);
              if (line) quantity(v.id, Math.min(line.quantity + 1, v.stock, 99));
              else
                update({
                  bag: [...bag, { productId: product.id, name: product.name, variant: v, quantity: 1 }],
                });
              open('bag');
            }}
          />
        )}
        <section className="shelf">
          <div className="section-heading">
            <h2>{heading}</h2>
            {home ? (
              <Link className="link" href="/?deals=yes">
                View all <ArrowRight size={16} />
              </Link>
            ) : (
              !product && (
                <select
                  className="sort"
                  aria-label="Sort products"
                  value={filter.sort ?? 'featured'}
                  onChange={(e) => router.push(browse(filter, { sort: e.target.value }))}
                >
                  <option value="featured">Featured</option>
                  <option value="low">Price · Low to high</option>
                  <option value="high">Price · High to low</option>
                </select>
              )
            )}
          </div>
          {!home && !product && (
            <div className="flex gap-4 flex-wrap items-center mb-6">
              <span className="muted">{total} products</span>
              <button type="button" className="link" onClick={() => open('categories')}>
                Categories
              </button>
              <Link href="/?all=1" className="link">
                Clear filters
              </Link>
            </div>
          )}
          <div className="products">
            {(product ? rows.slice(0, 5) : home ? rows.filter((p) => p.deal) : rows).map((p) => (
              <Card key={p.id} product={p} {...favorite(p)} />
            ))}
          </div>
          {!rows.length && <p className="muted py-8">No matches. Try another search or category.</p>}
          {total > 24 && !product && (
            <div className="flex gap-4 justify-center">
              {page > 1 && (
                <Link className="link" href={browse(filter, { page: String(page - 1) })}>
                  Previous
                </Link>
              )}
              {total > page * 24 && (
                <Link className="link" href={browse(filter, { page: String(page + 1) })}>
                  Next
                </Link>
              )}
            </div>
          )}
        </section>
      </main>
      {panel && !paying && (
        <Dialog
          key={panel}
          title={titles[panel]}
          onClose={() => {
            if (!busy) open(null);
          }}
        >
          {panel === 'categories' && (
            <div
              onClickCapture={(e) => {
                if ((e.target as Element).closest('a')) open(null);
              }}
            >
              <Categories full categories={categories} />
            </div>
          )}
          {panel === 'location' && (
            <GuestPin
              initial={pin}
              save={(pin) => {
                update({ pin });
                open(null);
              }}
            />
          )}
          {panel === 'addresses' && session?.user && (
            <AddressBook
              book={book}
              checkout={returnTo === 'checkout'}
              pin={pin}
              done={() => open(returnTo)}
              busy={busy}
              setBusy={setBusy}
            />
          )}
          {panel === 'wishlist' && (
            <>
              {saved.length === 0 && (
                <p className="muted">Tap the heart on any product to save it here.</p>
              )}
              {saved.map((p) => (
                <div className="line" key={p.id}>
                  {p.image ? (
                    <>
                      <Photo src={p.image} />
                      <Link className="flex-1" href={`/products/${p.id}`} onClick={() => open(null)}>
                        {p.name}
                        <br />
                        {money(p.price)}
                      </Link>
                    </>
                  ) : (
                    <p className="flex-1">{p.name} · Unavailable</p>
                  )}
                  <button
                    type="button"
                    className="icon"
                    aria-label="Remove"
                    onClick={() => update({ saved: saved.filter((x) => x.id !== p.id) })}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))}
            </>
          )}
          {panel === 'bag' &&
            (!bag.length ? (
              <p className="muted">Your bag is empty.</p>
            ) : (
              <>
                {bag.map(({ variant: v, quantity: n, name, productId }) => (
                  <div className="line" key={v.id}>
                    {v.image && <Photo src={v.image} />}
                    <div className="flex-1">
                      {v.image ? (
                        <Link
                          className="font-bold"
                          href={`/products/${productId}?variant=${v.id}`}
                          onClick={() => open(null)}
                        >
                          {name}
                        </Link>
                      ) : (
                        <b>{name}</b>
                      )}
                      <div className="muted">{Object.values(v.options).join(' · ')}</div>
                      {n > v.stock && (
                        <p className="text-negative">
                          {v.stock ? `Only ${v.stock} available` : 'Unavailable'}
                        </p>
                      )}
                      <div className="flex items-center flex-wrap">
                        <button
                          type="button"
                          className="icon"
                          aria-label="Decrease quantity"
                          onClick={() => quantity(v.id, n - 1)}
                        >
                          {n === 1 ? <Trash2 size={16} /> : <Minus size={16} />}
                        </button>
                        {n}
                        <button
                          type="button"
                          className="icon"
                          aria-label="Increase quantity"
                          disabled={n >= Math.min(99, v.stock)}
                          onClick={() => quantity(v.id, n + 1)}
                        >
                          <Plus size={16} />
                        </button>
                        <b className="ml-auto">{money(v.price * n)}</b>
                      </div>
                    </div>
                  </div>
                ))}
                <Button
                  className="w-full mt-5"
                  disabled={checking || !!error || bag.some((x) => x.quantity > x.variant.stock)}
                  onClick={() => {
                    if (direct) orderKey.current = '';
                    buyDirect(undefined);
                    open('checkout');
                  }}
                >
                  Checkout · {money(subtotal)}
                </Button>
              </>
            ))}
          {(panel === 'account' || panel === 'checkout') && (
            <>
              {authError && <p role="alert">{authError}</p>}
              {!session && !authError && <p>Loading…</p>}
              {session && !session.user && <Login demo={session.demo} onLogin={setUser} />}
              {panel === 'account' && !session?.user && (
                <div className="py-2 md:hidden">
                  <button type="button" className="link" onClick={() => open('location')}>
                    {pin || 'Set postcode'}
                  </button>
                </div>
              )}
              {session?.user &&
                (panel === 'account' ? (
                  <>
                    <p>{session.user.email}</p>
                    <Button
                      type="button"
                      className="ghost w-full mt-4"
                      onClick={() => addresses('account')}
                    >
                      My addresses
                    </Button>
                    <div className="my-6">
                      <h3>Recent orders</h3>
                      {orders.length ? (
                        orders.map((o) => (
                          <div className="line justify-between" key={o.id}>
                            <span>
                              #{o.id.slice(0, 8)} · {new Date(o.created).toLocaleDateString('en-IN')}
                            </span>
                            <span className="text-right">
                              <b>{money(o.total)}</b>
                              <small className="block muted">
                                {o.mode === 'test' ? 'Test · ' : ''}
                                {paymentLabel[o.status]}
                                {o.fulfillment !== 'received' && ` · ${o.fulfillment}`}
                              </small>
                              {o.status === 'pending' && (
                                <button
                                  className="link"
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    checkoutBag.current = false;
                                    void onlinePayment(() => paymentsApi.resume(o.id));
                                  }}
                                >
                                  Resume payment
                                </button>
                              )}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="muted">No orders yet.</p>
                      )}
                    </div>
                    <Button
                      className="ghost"
                      onClick={async () => {
                        await logout();
                        setOrders([]);
                      }}
                    >
                      Sign out
                    </Button>
                  </>
                ) : (
                  <Checkout
                    methodsVersion={versions?.methods}
                    lines={direct ? [direct] : bag}
                    busy={busy}
                    submit={checkout}
                    demo={session.demo}
                    book={book}
                    manage={() => addresses('checkout')}
                  />
                ))}
            </>
          )}
          {panel === 'payment' && pending && (
            <div className="grid gap-4">
              <h3>
                {paymentLabel[pending.status]} · {money(pending.total)}
              </h3>
              <p className="muted">
                Order #{pending.id.slice(0, 8)} {pending.mode === 'test' ? ' · Test mode' : ''}
              </p>
              {pending.status === 'pending' && (
                <>
                  <p>
                    Your items are reserved until{' '}
                    {new Date(pending.expires ?? '').toLocaleTimeString('en-IN')}. You can also resume in
                    Your account.
                  </p>
                  <Button
                    disabled={busy}
                    onClick={() => onlinePayment(() => paymentsApi.resume(pending.id))}
                  >
                    {busy ? 'Checking payment…' : 'Check status & retry'}
                  </Button>
                </>
              )}
              {pending.status === 'review' && (
                <p>
                  Payment was received after your reservation expired. Contact the store with this order
                  number. Please do not pay again.
                </p>
              )}
              {pending.status === 'expired' && (
                <p>Your reservation expired. Check your orders before starting a new checkout.</p>
              )}
              <Button className="ghost" disabled={busy} onClick={() => open('account')}>
                View orders
              </Button>
            </div>
          )}
          {panel === 'receipt' && receipt && (
            <div className="text-center grid justify-items-center gap-4">
              <CheckCircle2 size={52} className="text-positive" />
              <h3>Thanks for your order!</h3>
              <p>
                {paymentLabel[receipt.status]}
                {receipt.mode === 'test' ? ' · Test payment only' : ''}
              </p>
              <p>
                #{receipt.id.slice(0, 8)} · {money(receipt.total)}
              </p>
              <Button onClick={() => open(null)}>Continue shopping</Button>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
        </Dialog>
      )}
    </>
  );
}
