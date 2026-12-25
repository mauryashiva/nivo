-- Keep commerce outside the schemas exposed by the Supabase Data API.
create schema commerce;
revoke all on schema commerce from public;
create table commerce.accounts (
 id uuid primary key, email text not null, role text not null default 'customer' check(role in ('customer','admin'))
);
create table commerce.identities (
 issuer text not null, subject text not null, account_id uuid not null references commerce.accounts,
 primary key(issuer,subject)
);
create index identities_by_account on commerce.identities(account_id);
create table commerce.sessions (
 hash text primary key, account_id uuid not null references commerce.accounts, expires timestamptz not null
);
create index sessions_by_account on commerce.sessions(account_id);
create index sessions_expiry on commerce.sessions(expires);
create table commerce.assets (
 id uuid primary key, owner uuid not null references commerce.accounts, kind text not null, mime text not null, size integer not null
);
create index assets_by_owner on commerce.assets(owner);
create table commerce.categories (
 id text primary key, name text not null, parent text references commerce.categories, image text not null, position int not null
);
create index category_tree on commerce.categories(parent);
create table commerce.products (
 id text primary key, name text not null, brand text not null, category text not null references commerce.categories,
 description text not null, position integer not null
);
create index products_by_category on commerce.products(category);
create index products_by_position on commerce.products(position,id);
create table commerce.variants (
 id text primary key, product text not null references commerce.products, sku text unique not null,
 price integer not null check(price > 0), mrp integer not null check(mrp >= price),
 stock integer not null check(stock >= 0), image text not null, asset uuid references commerce.assets,
 options jsonb not null, specs jsonb not null, position integer not null,
 unique(product,options)
);
create index variants_by_asset on commerce.variants(asset);
create table commerce.orders (
 id uuid primary key, account_id uuid not null references commerce.accounts, request_key uuid not null,
 items jsonb not null, address text not null, total bigint not null check(total>0), created timestamptz not null default now(),
 unique(account_id,request_key)
);
create index orders_by_account on commerce.orders(account_id,created desc);
