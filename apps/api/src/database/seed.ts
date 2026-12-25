import type { Attributes } from '@nivo/types';
import type { Database } from '@/adapters/database/postgres/connection';

const categories = [
  ['electronics', 'Electronics', 'headphones'],
  ['mobiles', 'Mobiles', 'phone'],
  ['fashion', 'Fashion', 'sneaker'],
  ['home', 'Home & Kitchen', 'kettle'],
  ['beauty', 'Beauty', 'serum'],
  ['computers', 'Laptops', 'laptop'],
  ['furniture', 'Furniture', 'chair'],
  ['sports', 'Sports', 'ball'],
  ['groceries', 'Groceries', 'groceries'],
  ['toys', 'Toys & Games', 'car'],
  ['books', 'Books & Stationery', 'books'],
  ['automotive', 'Automotive', 'helmet'],
  ['men', 'Men’s Fashion', 'shirt', 'fashion'],
  ['women', 'Women’s Fashion', 'bag', 'fashion'],
  ['kids', 'Kids’ Fashion', 'sneaker', 'fashion'],
] as const;
// Fixture amounts in rupees are converted into integer paise before storage.
const products: [string, string, string, string, number, number, string, Record<string, string[]>?][] = [
  [
    'phone',
    'Arc',
    'S1 Pro 5G',
    'mobiles',
    24999,
    32999,
    'A crisp OLED display, all-day battery and a versatile triple camera.',
    {
      Colour: ['White', 'Blue', 'Black'],
      RAM: ['8 GB', '6 GB', '12 GB'],
      Storage: ['128 GB', '256 GB', '512 GB'],
    },
  ],
  [
    'sneaker',
    'Stride',
    'Court Classic Sneakers',
    'men',
    2999,
    4999,
    'A soft suede finish with a cushioned sole for everyday wear.',
    { Size: ['UK 7', 'UK 8', 'UK 9', 'UK 10'] },
  ],
  [
    'headphones',
    'Sonic',
    'Air Pro Wireless Headphones',
    'electronics',
    5999,
    9999,
    'Adaptive noise cancellation, soft over-ear cushions and 40 hours of listening time.',
    { Colour: ['Midnight blue'] },
  ],
  [
    'bag',
    'Lune',
    'Everyday Leather Tote',
    'women',
    3499,
    4999,
    'A structured carryall with a roomy interior and a detachable strap.',
  ],
  [
    'laptop',
    'Orbit',
    'Air 14 Laptop',
    'computers',
    52999,
    65999,
    'A compact aluminium body with a bright, high-resolution screen.',
    {
      Processor: ['Core i5', 'Core i7'],
      RAM: ['16 GB', '32 GB'],
      Storage: ['512 GB', '1 TB'],
      Graphics: ['Integrated'],
    },
  ],
  [
    'kettle',
    'Haven',
    'Retro Electric Kettle',
    'home',
    1899,
    2499,
    'A pour-friendly spout and cool-touch handle in a soft sage finish.',
    { Capacity: ['1.2 L', '1.7 L'] },
  ],
  [
    'serum',
    'Bloom',
    'Hydrating Serum',
    'beauty',
    699,
    999,
    'A light, fragrance-free serum for daily hydration.',
    { Volume: ['30 ml', '50 ml'] },
  ],
  [
    'chair',
    'Haven',
    'Bouclé Lounge Chair',
    'furniture',
    12999,
    18999,
    'A curved back and textured upholstery with solid wood legs.',
    { Material: ['Bouclé'], Colour: ['Sand'], Dimensions: ['75 × 80 cm', '85 × 90 cm'] },
  ],
  [
    'ball',
    'Stride',
    'Indoor Basketball',
    'sports',
    999,
    1299,
    'A textured surface with deep channels for control.',
    { Size: ['6', '7'] },
  ],
  [
    'groceries',
    'Harvest',
    'Fresh Vegetable Box',
    'groceries',
    399,
    499,
    'A selection of fresh seasonal vegetables.',
    { Weight: ['1 kg', '2 kg'], 'Pack size': ['Single', 'Double'] },
  ],
  ['car', 'Mini', 'Grand Prix Racer', 'toys', 799, 1199, 'A bright red toy car with rolling wheels.'],
  [
    'books',
    'Paper',
    'Clothbound Notebook Set',
    'books',
    799,
    999,
    'Five hardback notebooks with ruled paper.',
  ],
  [
    'helmet',
    'Apex',
    'Full Face Helmet',
    'automotive',
    2999,
    4599,
    'Gloss black shell with a clear visor.',
    { Size: ['M', 'L'] },
  ],
  [
    'shirt',
    'Lune',
    'Oxford Cotton Shirt',
    'men',
    1499,
    1999,
    'A relaxed cut with a button-down collar.',
    { Size: ['S', 'M', 'L', 'XL'], Colour: ['Blue'], Fabric: ['Cotton'] },
  ],
  [
    'kids-shoes',
    'Stride',
    'Junior Court Sneakers',
    'kids',
    1299,
    1999,
    'A lightweight court shoe for little feet.',
    { Size: ['UK 1', 'UK 2', 'UK 3'] },
  ],
];
const art = (name: string) => `/api/art/${name}.webp`;
function combinations(attributes: Record<string, string[]>) {
  return Object.entries(attributes).reduce<Attributes[]>(
    (rows, [key, values]) => rows.flatMap((row) => values.map((value) => ({ ...row, [key]: value }))),
    [{}],
  );
}
export async function seed(db: Database) {
  await db.transaction(async (tx) => {
    for (const [index, [id, name, image, parent]] of categories.entries()) {
      await tx.rows(
        'insert into commerce.categories values($1,$2,$3,$4,$5) on conflict(id) do nothing',
        [id, name, parent ?? null, art(image), index],
      );
    }
    for (const [
      index,
      [id, brand, name, category, price, mrp, description, attributes],
    ] of products.entries()) {
      const inserted = await tx.rows(
        'insert into commerce.products(id,name,brand,category,description,position) values($1,$2,$3,$4,$5,$6) on conflict(id) do nothing returning id',
        [id, name, brand, category, description, index],
      );
      if (!inserted.length) continue;
      for (const [position, options] of combinations(attributes ?? {}).entries()) {
        const image =
          id === 'phone' && options.Colour !== 'White'
            ? `${options.Colour?.toLowerCase()}-phone`
            : id === 'kids-shoes'
              ? 'sneaker'
              : id;
        const extra =
          id === 'phone'
            ? (Number.parseInt(options.Storage ?? '128', 10) - 128) * 12 +
              (Number.parseInt(options.RAM ?? '8', 10) - 8) * 900
            : Math.floor(price * position * 0.055);
        const sku = `${id.toUpperCase()}-${position + 1}`;
        await tx.rows(
          `insert into commerce.variants(id,product,sku,price,mrp,stock,image,options,specs,position)
 values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) on conflict(id) do nothing`,
          [
            sku.toLowerCase(),
            id,
            sku,
            (price + extra) * 100,
            (mrp + extra) * 100,
            position === 26 ? 0 : 5 + ((index + position) % 17),
            art(image),
            JSON.stringify(options),
            JSON.stringify({ Brand: brand, ...options }),
            position,
          ],
        );
      }
    }
  });
}
