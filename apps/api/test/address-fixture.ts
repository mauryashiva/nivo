import assert from 'node:assert/strict';
import type { AddressInput } from '@nivo/types';

export const home: AddressInput = {
  firstName: 'Riya',
  lastName: 'Sharma',
  phone: '9876543210',
  kind: 'Home',
  pin: '401107',
  state: 'Maharashtra',
  district: 'Thane',
  house: 'Flat 3',
  street: 'Sample Street, Mira Road',
  landmark: '',
  isDefault: false,
};
export async function savedHome(request: Promise<Response>) {
  const res = await request;
  assert.equal(res.status, 201);
  const { id } = await res.json();
  return { id, revision: 1 };
}
