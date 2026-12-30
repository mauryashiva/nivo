export const helpPaths = {
  contact: '/help/contact-us',
  shipping: '/help/shipping-and-delivery',
  returns: '/help/cancellation-and-refunds',
  privacy: '/help/privacy-policy',
  terms: '/help/terms-and-conditions',
  about: '/help/about-us',
} as const;

export type Topic = keyof typeof helpPaths;
