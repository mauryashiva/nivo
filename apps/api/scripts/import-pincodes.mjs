import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

// Run from apps/api with the path to a local India postal export.
const source = process.argv[2];
if (!source)
  throw new Error('Pass the directory containing states, union-territories and localities.json');
const read = (name) => JSON.parse(readFileSync(join(source, name), 'utf8'));
const extra = read('localities.json');
const pins = {};
let offices = 0;
for (const dir of ['states', 'union-territories']) {
  for (const file of readdirSync(join(source, dir))
    .filter((x) => x.endsWith('.json'))
    .sort()) {
    for (const { pincode: pin, postOffices } of read(join(dir, file))) {
      if (!/^[1-9]\d{5}$/.test(pin)) throw new Error('Invalid PIN');
      pins[pin] ??= [];
      const groups = pins[pin];
      for (const { officeName, state, district } of postOffices) {
        offices++;
        const area =
          officeName
            .trim()
            .replace(/\s+[BSH]\.?O\.?$/i, '')
            .trim() || officeName.trim();
        if (!state || !district || !area) throw new Error('Incomplete postal location');
        let group = groups.find((g) => g.state === state && g.district === district);
        if (!group) {
          group = { state, district, areas: [] };
          groups.push(group);
        }
        group.areas.push(area);
      }
    }
  }
}
for (const [pin, groups] of Object.entries(pins)) {
  if (!groups.length) throw new Error('Empty PIN');
  if (extra[pin] && groups.length === 1) groups[0].areas.unshift(...extra[pin].areas);
  for (const group of groups) {
    group.areas = [...new Set(group.areas)].sort();
  }
}
const total = Object.keys(pins).length;
if (total < 19000 || offices < 160000) throw new Error('Incomplete postal export');
writeFileSync(
  new URL('../data/india-pincodes.json.gz', import.meta.url),
  gzipSync(JSON.stringify(pins), { level: 9 }),
);
console.log({
  total,
  offices,
  multipleDistricts: Object.values(pins).filter((g) => g.length > 1).length,
});
