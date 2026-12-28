import { z } from 'zod';

export const pinCode = z.string().regex(/^[1-9]\d{5}$/, 'Enter a six-digit PIN code.');
export type PostalDistrict = { state: string; district: string; areas: string[] };
export const addressKinds = ['Home', 'Office', 'Other'] as const;
export const streetMaxLength = 250;
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\r\n]+$/);
export const addressInput = z.strictObject({
  firstName: line(60),
  lastName: line(60),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.'),
  pin: pinCode,
  state: line(100),
  district: line(100),
  // Older addresses stored a postal locality separately from the street.
  area: line(90).optional(),
  house: line(80),
  street: line(streetMaxLength),
  landmark: z
    .string()
    .trim()
    .max(90)
    .regex(/^[^\r\n]*$/),
  kind: z.enum(addressKinds),
  isDefault: z.boolean(),
});
export type AddressInput = z.infer<typeof addressInput>;
export type Address = AddressInput & { id: string; revision: number };
export const addressUpdate = addressInput.extend({ revision: z.number().int().positive() });
export function streetLine({ street, area }: Pick<AddressInput, 'street' | 'area'>) {
  if (!area || street.split(',').some((part) => part.trim().toLowerCase() === area.toLowerCase()))
    return street;
  return `${street}, ${area}`;
}
export function addressLines(a: AddressInput) {
  return [
    [a.house, streetLine(a), a.landmark].filter(Boolean).join(', '),
    `${a.district}, ${a.state} – ${a.pin}`,
  ];
}
export function deliverySnapshot(a: AddressInput) {
  return [`${a.firstName} ${a.lastName}`, ...addressLines(a), 'India', `+91 ${a.phone}`].join(', ');
}
