import Link from 'next/link';
import type { ReactNode } from 'react';
import { ContactOptions } from '@/components/help/contact-options';
import { delivery, support } from '@/config/store-info';
import { helpPaths, type Topic } from '@/lib/help';

type Article = {
  intro: string;
  sections: { heading: string; body: ReactNode }[];
};

function Email({ address }: { address: string }) {
  return <a href={`mailto:${address}`}>{address}</a>;
}

export const articles: Record<(typeof helpPaths)[Topic], Article> = {
  [helpPaths.contact]: {
    intro: 'Have a question about a product, order or payment? Choose the easiest way to reach Nivo.',
    sections: [
      { heading: 'Get in touch', body: <ContactOptions /> },
      {
        heading: 'Help with an order',
        body: (
          <p>
            For delivery, cancellation or return requests, email <Email address={support.email} />.
            Include your order number, the item name and a short description of what happened. You can
            find your order number in <strong>Account → Recent orders</strong>.
          </p>
        ),
      },
      {
        heading: 'Payment questions',
        body: (
          <p>
            For payment issues, invoices or refund status, email <Email address={support.billingEmail} />
            . Include the amount, date and transaction reference. Never share a password, OTP, UPI PIN,
            CVV or full card number.
          </p>
        ),
      },
      {
        heading: 'Complaints and privacy requests',
        body: (
          <p>
            Email <Email address={support.email} /> with “Complaint” or “Privacy request” in the subject.
            Tell us what you need help with and how we can reach you.
          </p>
        ),
      },
    ],
  },
  [helpPaths.shipping]: {
    intro: `${delivery.charge}. Most orders arrive within ${delivery.estimate}.`,
    sections: [
      {
        heading: 'Delivery charges',
        body: (
          <p>
            There is no minimum order value for free delivery. The total shown at checkout includes
            delivery.
          </p>
        ),
      },
      {
        heading: 'Delivery address',
        body: (
          <p>
            Enter your six-digit Indian PIN code and check the district and state. Add your house or flat
            number, street, and a mobile number where the courier can reach you. For a question about
            service to your area, <Link href={helpPaths.contact}>send us your PIN code</Link> before you
            order.
          </p>
        ),
      },
      {
        heading: 'Delivery time',
        body: (
          <p>
            Allow {delivery.estimate} from the date you place your order. This is an estimate. Local
            disruptions or an incomplete address can delay delivery. If your order hasn’t arrived after
            that window, email <Email address={support.email} /> with your order number.
          </p>
        ),
      },
      {
        heading: 'Need to change an address?',
        body: (
          <p>
            Contact us as soon as possible before dispatch. Editing a saved address only affects future
            orders. We’ll check whether the address on your current order can still be changed.
          </p>
        ),
      },
    ],
  },
  [helpPaths.returns]: {
    intro:
      'You can request a cancellation before dispatch. Once an order has shipped, we don’t offer refunds for a change of mind.',
    sections: [
      {
        heading: 'Before dispatch',
        body: (
          <p>
            Email <Email address={support.email} /> or{' '}
            <Link href={helpPaths.contact}>call or WhatsApp us</Link> with your order number and the
            items you want to cancel. We’ll check whether they have shipped. A request is complete when
            we confirm the cancellation.
          </p>
        ),
      },
      {
        heading: 'After dispatch',
        body: (
          <p>
            Please check the size, colour, configuration and quantity before ordering. If the item
            arrived as described and you want a different option, contact us before sending anything
            back. We don’t issue change-of-mind refunds.
          </p>
        ),
      },
      {
        heading: 'If something went wrong',
        body: (
          <p>
            Contact us if an order is missing, late, damaged, defective, counterfeit, incorrect or
            different from its description. Include your order number and, if available, photos of the
            issue. We’ll review the problem and explain return arrangements, any costs and your options.
            This policy does not limit your rights to a return, replacement or refund under applicable
            law.
          </p>
        ),
      },
      {
        heading: 'Eligible refunds',
        body: (
          <>
            <p>
              If we confirm a prepaid cancellation or a refund is due, the money goes back to the
              original payment method for online orders. No payment is due for a cancelled
              cash-on-delivery order. For a refund on a delivered cash order, contact us to arrange
              repayment.
            </p>
            <p>
              After we initiate a standard online refund, allow 3–5 working days for processing and a
              further 5–7 working days for your bank to credit the amount. Timing can vary. See{' '}
              <a href="https://razorpay.com/docs/payments/refunds/normal/">Razorpay’s refund guide</a> or
              email <Email address={support.billingEmail} /> with your payment reference.
            </p>
          </>
        ),
      },
    ],
  },
  [helpPaths.privacy]: {
    intro:
      'This policy explains what Nivo collects when you browse, sign in or place an order, and how you can manage your information.',
    sections: [
      {
        heading: 'Account and delivery details',
        body: (
          <p>
            We use your email and sign-in details to authenticate your account. When you save an address,
            we use the recipient’s name, mobile number, postal address and PIN code to process and
            deliver orders. We use details you send to support to answer your request.
          </p>
        ),
      },
      {
        heading: 'Orders and payments',
        body: (
          <p>
            We record the items, amount, order address, payment status and transaction references to
            fulfil purchases, reconcile payments and handle refunds. When you choose online payment,
            Razorpay receives the order reference, amount and email. You enter payment credentials in its
            checkout.
          </p>
        ),
      },
      {
        heading: 'Cookies and device storage',
        body: (
          <p>
            A session cookie keeps you signed in. Your bag, wishlist, guest PIN code and appearance
            preferences are saved in your browser. We use session storage for your address selection. On
            shared devices, sign out and clear site data to remove saved shopping details.
          </p>
        ),
      },
      {
        heading: 'Service providers',
        body: (
          <p>
            Our hosting, authentication, storage, payment and delivery providers process information
            needed to perform their services. If you choose WhatsApp, your conversation also goes through
            that service. We may disclose records when required by law.
          </p>
        ),
      },
      {
        heading: 'Managing your information',
        body: (
          <p>
            Use <strong>Account → My addresses</strong> to edit or delete a saved address. Existing order
            records keep their original delivery details. We retain records needed to process purchases,
            handle disputes and meet legal obligations. Email <Email address={support.email} /> to
            request access, correction or deletion of your information.
          </p>
        ),
      },
    ],
  },
  [helpPaths.terms]: {
    intro:
      'These terms apply when you shop at Nivo. Please review your selection, total and delivery address before placing an order.',
    sections: [
      {
        heading: 'Your account',
        body: (
          <p>
            Use accurate contact and delivery details. Keep your sign-in credentials private. If you
            notice an order you didn’t place, email <Email address={support.email} /> promptly.
          </p>
        ),
      },
      {
        heading: 'Products, pricing and availability',
        body: (
          <p>
            Prices are shown in Indian rupees. The price, specifications and availability depend on your
            selected option. Saving an item in your bag or wishlist does not reserve stock. We check
            price and availability again when you order.
          </p>
        ),
      },
      {
        heading: 'Payments',
        body: (
          <p>
            Choose an available payment method at checkout. For cash on delivery, pay when the order
            arrives. For online payment, wait for confirmation. If you see a debit while an order is
            pending, check <strong>Account → Recent orders</strong> and email{' '}
            <Email address={support.billingEmail} /> before paying again.
          </p>
        ),
      },
      {
        heading: 'Delivery and cancellations',
        body: (
          <p>
            Our <Link href={helpPaths.shipping}>shipping and delivery policy</Link> explains charges and
            delivery estimates. You can request cancellation before dispatch. Read our{' '}
            <Link href={helpPaths.returns}>cancellation and refund policy</Link> for exceptions and how
            to report an issue.
          </p>
        ),
      },
      {
        heading: 'Privacy and consumer rights',
        body: (
          <p>
            Read our <Link href={helpPaths.privacy}>privacy policy</Link> to understand how we handle
            your details. Nothing in these terms limits consumer rights under applicable Indian law.
          </p>
        ),
      },
    ],
  },
  [helpPaths.about]: {
    intro:
      'Nivo is an online store for everyday essentials, from headphones and laptops to kitchenware, clothing and books.',
    sections: [
      {
        heading: 'Choose the right option',
        body: (
          <p>
            Compare colours, sizes and configurations on the product page. Select an option to see its
            price, specifications and availability before you add it to your bag.
          </p>
        ),
      },
      {
        heading: 'From checkout to your door',
        body: (
          <p>
            We offer free delivery on every order, with an estimated delivery time of {delivery.estimate}
            . Check our <Link href={helpPaths.shipping}>delivery guide</Link> for help entering your
            address.
          </p>
        ),
      },
      {
        heading: 'A question about a purchase?',
        body: (
          <p>
            We’re available by email, phone and WhatsApp. If you already placed an order, have the order
            number from your account ready so we can look it up.
          </p>
        ),
      },
    ],
  },
};
