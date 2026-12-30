import { ArrowUpRight, Mail, MessageCircle, Phone } from 'lucide-react';
import { support } from '@/config/store-info';

const contacts = [
  {
    label: 'Email',
    value: support.email,
    icon: Mail,
    href: `mailto:${support.email}`,
  },
  {
    label: 'Call',
    value: support.phone,
    icon: Phone,
    href: `tel:${support.phone.replaceAll(' ', '')}`,
  },
  {
    label: 'WhatsApp',
    value: support.phone,
    icon: MessageCircle,
    href: `https://wa.me/${support.phone.replace(/\D/g, '')}`,
  },
];

export function ContactOptions() {
  return (
    <address className="help-contact">
      {contacts.map(({ href, label, value, icon: Icon }) => (
        <a key={label} href={href}>
          <Icon size={20} aria-hidden="true" />
          <span>
            <small>{label}</small>
            {value}
          </span>
          <ArrowUpRight size={17} aria-hidden="true" />
        </a>
      ))}
    </address>
  );
}
