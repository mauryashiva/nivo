import type { Confirmation, PaymentSession } from '@nivo/types';

type Callback = { razorpay_payment_id: string; razorpay_signature: string; razorpay_order_id: string };
type Constructor = new (options: Record<string, unknown>) => { open(): void };
let loading: Promise<Constructor> | undefined;
function load() {
  if (loading) return loading;
  loading = new Promise<Constructor>((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => {
      script.remove();
      reject(new Error('Checkout timeout'));
    }, 12000);
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      clearTimeout(timer);
      const sdk = (window as Window & { Razorpay?: Constructor }).Razorpay;
      if (sdk) resolve(sdk);
      else reject(new Error('Checkout unavailable'));
    };
    script.onerror = () => {
      clearTimeout(timer);
      script.remove();
      reject(new Error('Checkout unavailable'));
    };
    document.head.appendChild(script);
  });
  loading.catch(() => {
    loading = undefined;
  });
  return loading;
}
export async function openRazorpay({ order, checkout }: PaymentSession, email: string) {
  if (!checkout) throw new Error('Missing checkout');
  const Razorpay = await load();
  return new Promise<Confirmation | null>((resolve, reject) => {
    const instance = new Razorpay({
      key: checkout.key,
      order_id: checkout.reference,
      amount: order.total,
      currency: 'INR',
      name: 'Nivo',
      description: `Order #${order.id.slice(0, 8)}`,
      prefill: { email },
      theme: { color: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() },
      modal: { ondismiss: () => resolve(null) },
      handler: (response: Callback) => {
        if (response.razorpay_order_id !== checkout.reference) {
          reject(new Error('Order mismatch'));
          return;
        }
        resolve({ paymentId: response.razorpay_payment_id, signature: response.razorpay_signature });
      },
    });
    instance.open();
  });
}
