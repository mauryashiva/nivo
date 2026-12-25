-- Existing rows remain published. The catalog reads only the published columns.
alter table commerce.products
 add column status text not null default 'active' check(status in ('active','draft','archived')),
 add column revision int not null default 1,
 add column draft jsonb,
 add column dimensions jsonb not null default '[]',
 add column seo jsonb not null default '{}';
create index products_status on commerce.products(status,position);

create table commerce.attributes(
 name text primary key, display text not null check(display in ('Buttons','Dropdown','Swatches')),
 visual boolean not null
);
create table commerce.attribute_values(
 attribute text references commerce.attributes on delete cascade,
 value text not null, tint text, position int not null,
 primary key(attribute,value)
);
create table commerce.category_attributes(
 category text references commerce.categories on delete cascade,
 attribute text references commerce.attributes on delete cascade,
 primary key(category,attribute)
);
create index attributes_by_name on commerce.category_attributes(attribute);

-- One ordered collection for product, attribute and SKU images. Draft links
-- also hold foreign keys, preventing accidental deletion of shared originals.
create table commerce.product_media(
 product text not null references commerce.products on delete cascade,
 draft boolean not null, position int not null, scope text not null, alt text not null,
 asset uuid references commerce.assets, art text,
 check ((asset is null) <> (art is null)),
 primary key(product,draft,position)
);
create index media_by_file on commerce.product_media(asset);
create table commerce.media_expiry(
 asset uuid primary key references commerce.assets on delete cascade,
 due timestamptz not null
);
create index media_by_expiry on commerce.media_expiry(due);
create table commerce.file_cleanup(
 asset uuid primary key, retry_at timestamptz not null default now()
);
create table commerce.catalog_version(
 singleton boolean primary key default true check(singleton), version bigint not null default 1
);
insert into commerce.catalog_version default values;

do $$
begin
 if exists(select from pg_roles where rolname='commerce_app') then
   grant select,insert,update,delete on commerce.attributes,commerce.attribute_values,
     commerce.category_attributes,commerce.product_media,commerce.media_expiry,commerce.file_cleanup to commerce_app;
   grant select,update(version) on commerce.catalog_version to commerce_app;
   grant insert,delete,update(name,brand,category,description,status,revision,draft,dimensions,seo)
     on commerce.products to commerce_app;
   grant insert,delete on commerce.variants to commerce_app;
 end if;
end $$;
