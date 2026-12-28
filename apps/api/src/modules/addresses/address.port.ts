import type { Address, AddressInput } from '@nivo/types';

export type AddressChange =
  | { kind: 'add'; data: AddressInput }
  | { kind: 'edit'; id: string; revision: number; data: AddressInput }
  | { kind: 'default'; id: string }
  | { kind: 'remove'; id: string };

export abstract class AddressRepository {
  abstract list(owner: string): Promise<Address[]>;
  abstract change(owner: string, change: AddressChange): Promise<{ entries: Address[]; id: string }>;
}
