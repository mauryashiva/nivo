import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { BadRequestException } from '@nestjs/common';
import { type AddressInput, type PostalDistrict, pinCode } from '@nivo/types';

const directory: Record<string, PostalDistrict[]> = JSON.parse(
  gunzipSync(readFileSync('data/india-pincodes.json.gz')).toString('utf8'),
);
export function postalDistricts(pin: string) {
  const groups = directory[pinCode.parse(pin)];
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
