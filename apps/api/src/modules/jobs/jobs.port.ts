import type { FileKind } from '@nivo/types';

export type JobName = 'payments' | 'cleanup';
export abstract class JobLeases {
  abstract acquire(job: JobName, token: string): Promise<boolean>;
  abstract release(job: JobName, token: string): Promise<void>;
}

export type Ticket = { id: string; owner: string; kind: FileKind; bytes: number };
export abstract class UploadTickets {
  abstract create(ticket: Ticket): Promise<void>;
  abstract consume(id: string, owner: string, product: boolean): Promise<Ticket | undefined>;
  abstract expired(): Promise<string[]>;
  abstract remove(id: string): Promise<void>;
}
