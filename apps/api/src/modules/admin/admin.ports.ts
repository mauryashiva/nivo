import type { AdminDirectory, AdminProfile, AdminSummary, AdminUser, Order } from '@nivo/types';

export type AdminRecord = AdminUser & { passwordHash: string };
export type AdminTicket = { userId: string; sessionId: string };
export type Registration = { signup: boolean; initial: boolean };

export abstract class AdminTokens {
  abstract sign(ticket: AdminTicket, expires: Date): Promise<string>;
  abstract verify(token: string): Promise<AdminTicket | null>;
}

export abstract class AdminRepository {
  abstract registration(): Promise<Registration>;
  abstract toggle(enabled: boolean): Promise<void>;
  abstract invite(hash: string, initial: boolean, expires: Date): Promise<void>;
  abstract create(data: AdminProfile, passwordHash: string, codeHash?: string): Promise<AdminUser>;
  abstract edit(id: string, data: AdminProfile): Promise<AdminUser>;
  abstract directory(q: string, page: number): Promise<AdminDirectory>;
  abstract credentials(identifier: string): Promise<AdminRecord | undefined>;
  abstract issue(user: AdminRecord, hash: string, expires: Date): Promise<AdminUser>;
  abstract current(id: string, hash: string): Promise<AdminUser | null>;
  abstract revoke(hash: string): Promise<void>;
  abstract password(id: string, hash: string, previous?: string): Promise<void>;
  abstract status(actor: string, id: string, active: boolean): Promise<void>;
  abstract summary(): Promise<AdminSummary>;
  abstract orders(page: number): Promise<Order[]>;
}
