import { Building2, FileText, Headset, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import { helpPaths } from '@/lib/help';

export const topics = [
  {
    href: helpPaths.contact,
    title: 'Contact us',
    description: 'Get help with a purchase or a payment.',
    icon: Headset,
  },
  {
    href: helpPaths.shipping,
    title: 'Shipping and delivery',
    description: 'Check delivery areas, charges and timing.',
    icon: Truck,
  },
  {
    href: helpPaths.returns,
    title: 'Cancellation and refunds',
    description: 'Request a cancellation or report an issue with an item.',
    icon: RotateCcw,
  },
  {
    href: helpPaths.privacy,
    title: 'Privacy policy',
    description: 'See what information we use and how to manage it.',
    icon: ShieldCheck,
  },
  {
    href: helpPaths.terms,
    title: 'Terms and conditions',
    description: 'Read the terms for shopping and paying at Nivo.',
    icon: FileText,
  },
  {
    href: helpPaths.about,
    title: 'About us',
    description: 'Explore what you can shop for at Nivo.',
    icon: Building2,
  },
];

export function findTopic(slug: string) {
  return topics.find((topic) => topic.href === `/help/${slug}`);
}
