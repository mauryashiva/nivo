import type { PaymentSession } from '@nivo/types';
import { openRazorpay } from '@/lib/payments/razorpay';
export function openPayment(session: PaymentSession, email: string) {
  switch (session.checkout?.provider) {
    case 'razorpay':
      return openRazorpay(session, email);
    default:
      throw new Error('Unsupported payment provider');
  }
}
