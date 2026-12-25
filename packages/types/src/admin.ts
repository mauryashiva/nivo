import { z } from 'zod';

const name = z.string().trim().min(1, 'Enter a name.').max(60);
export const adminProfile = z.strictObject({
  firstName: name,
  lastName: name,
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9][a-z0-9_.-]{2,29}$/,
      'Use 3–30 letters, digits, dots, underscores or hyphens. Start with a letter or digit.',
    ),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number starting with 6–9.'),
});
const passwordFields = {
  password: z
    .string()
    .min(12, 'Use at least 12 characters.')
    .max(128)
    .refine((s) => !!s.trim(), 'Choose a password.'),
  confirmPassword: z.string().max(128),
};
const matches = (input: { password: string; confirmPassword: string }) =>
  input.password === input.confirmPassword;
const mismatch = { path: ['confirmPassword'], message: 'Passwords do not match.' };
export const adminPassword = z.strictObject(passwordFields).refine(matches, mismatch);
export const adminChange = z
  .strictObject({ ...passwordFields, currentPassword: z.string().min(1).max(128) })
  .refine(matches, mismatch);
export const adminCreate = adminProfile.extend(passwordFields).refine(matches, mismatch);
export const adminSignup = adminProfile
  .extend({ ...passwordFields, code: z.string().trim().min(20, 'Enter a valid code.').max(100) })
  .refine(matches, mismatch);
export const adminCredentials = z.strictObject({
  identifier: z.string().trim().toLowerCase().min(1).max(254),
  password: z.string().min(1).max(128),
});
export const adminQuery = z.strictObject({
  q: z.string().trim().max(80).default(''),
  page: z.coerce.number().int().min(1).max(10000).default(1),
});
export const adminPageSize = 12;
export type AdminProfile = z.infer<typeof adminProfile>;
export type AdminCreate = z.infer<typeof adminCreate>;
export type AdminUser = AdminProfile & { id: string; active: boolean };
export type AdminSession = { user: AdminUser | null; signup: boolean; initial: boolean; demo: boolean };
export type AdminDirectory = { users: AdminUser[]; total: number; signup: boolean };
export type AdminSummary = { products: number; categories: number; orders: number; users: number };
