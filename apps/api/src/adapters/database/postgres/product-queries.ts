import { filePrefix, type ProductMedia } from '@nivo/types';
import type { Query } from '@/adapters/database/postgres/connection';

const details = `p.dimensions,p.seo,
 coalesce((select jsonb_agg(jsonb_build_object('src',coalesce('/api/files/'||m.asset::text,m.art),'alt',m.alt,'scope',m.scope) order by m.position)
 from commerce.product_media m where m.product=p.id and not m.draft),'[]'::jsonb) media,`;
const projection = (fields: string) => `select p.id,p.name,p.brand,p.category,p.description,${fields}
 jsonb_agg(jsonb_build_object('id',v.id,'sku',v.sku,'price',v.price,'mrp',v.mrp,'stock',v.stock,'options',v.options,'specs',v.specs,
 'image',coalesce('/api/files/'||v.asset::text,v.image)) order by v.position) as variants
 from commerce.products p join commerce.variants v on v.product=p.id`;
export const productProjection = projection(details);
export const catalogProjection = projection('');

export const source = (src: string) =>
  src.startsWith(filePrefix)
    ? { asset: src.slice(filePrefix.length), art: null }
    : { asset: null, art: src };
export async function writeMedia(tx: Query, id: string, media: ProductMedia[], draft: boolean) {
  const links = media.map(({ src, alt, scope }, position) => ({ ...source(src), position, scope, alt }));
  const result = await tx.rows(
    `insert into commerce.product_media(product,draft,position,scope,alt,asset,art)
 select $1,$2,m.position,m.scope,m.alt,m.asset,m.art from jsonb_to_recordset($3::jsonb)
 as m(position int,scope text,alt text,asset uuid,art text)
 where m.asset is null or exists(select from commerce.assets a where a.id=m.asset and a.kind='product') returning position`,
    [id, draft, JSON.stringify(links)],
  );
  return result.length === media.length;
}
export async function changed(tx: Query) {
  await tx.rows('update commerce.catalog_version set version=version+1 where singleton');
}
export async function expireMedia(tx: Query, id: string) {
  await tx.rows(
    `insert into commerce.media_expiry(asset,due)
 select asset,now()+interval '24 hours' from (
 select asset from commerce.product_media where product=$1 and asset is not null
 union select asset from commerce.variants where product=$1 and asset is not null) files
 on conflict(asset) do update set due=excluded.due`,
    [id],
  );
}
