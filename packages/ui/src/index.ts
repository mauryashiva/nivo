export * from './account';
export * from './appearance';
export * from './gallery';
export * from './matches-search';
export * from './phone-field';
export * from './primitives';
export * from './search-select';
export const money = (paise: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(paise / 100);
export const discount = (price: number, mrp: number) => Math.round(100 * (1 - price / mrp));
