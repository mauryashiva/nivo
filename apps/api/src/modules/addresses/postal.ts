import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { BadRequestException } from '@nestjs/common';
import { type AddressInput, type PostalDistrict, pinCode } from '@nivo/types';

let directory: Record<string, PostalDistrict[]> | undefined;
export function postalDistricts(pin: string) {
  const code = pinCode.parse(pin);
  // Pay the decompression cost only on instances serving an address lookup.
  directory ??= JSON.parse(
    gunzipSync(readFileSync(join(__dirname, '../../../data/india-pincodes.json.gz'))).toString('utf8'),
  ) as Record<string, PostalDistrict[]>;
  const groups = directory[code];
  if (!groups) throw new BadRequestException('PIN code not found. Check all six digits.');
  return groups;
}

export function validateLocation(data: AddressInput) {
  const valid = postalDistricts(data.pin).some(
    (g) =>
      g.state === data.state &&
      g.district === data.district &&
      (!data.area || g.areas.includes(data.area)),
  );
  if (!valid) throw new BadRequestException('Check the district and state for this PIN code.');
  return data;
}
