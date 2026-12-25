-- Keep administration independent of customer identities and provider-specific schemas.
create table commerce.admin_users (
  id uuid primary key,
  first_name text not null, last_name text not null,
  username text not null unique check (username = lower(username)),
  email text not null unique check (email = lower(email)),
  phone text not null unique check (phone ~ '^[+]91[6-9][0-9]{9}$'),
  password_hash text not null,
  active boolean not null default true,
  created timestamptz not null default now()
);
create table commerce.admin_sessions (
  hash text primary key,
  admin_id uuid not null references commerce.admin_users,
  expires timestamptz not null
);
create index admin_session_user on commerce.admin_sessions(admin_id);
create index admin_session_expiry on commerce.admin_sessions(expires);
create table commerce.admin_settings (
  singleton boolean primary key default true check(singleton),
  signup boolean not null default false
);
insert into commerce.admin_settings default values;
create table commerce.admin_invitations (
  hash text primary key, initial boolean not null, expires timestamptz not null
);

-- Keep a foreign key for each type of file owner, including existing customer files.
alter table commerce.assets
  alter column owner drop not null,
  add column admin_owner uuid references commerce.admin_users,
  add constraint one_asset_owner check ((owner is null) <> (admin_owner is null)),
  add constraint admin_product_only check (admin_owner is null or kind='product');
create index assets_by_admin on commerce.assets(admin_owner) where admin_owner is not null;

do $$
begin
  if exists (select from pg_roles where rolname='commerce_app') then
    grant select,insert on commerce.admin_users to commerce_app;
    grant update(first_name,last_name,username,email,phone,password_hash,active) on commerce.admin_users to commerce_app;
    grant select,insert,delete on commerce.admin_sessions,commerce.admin_invitations to commerce_app;
    grant select,update(signup) on commerce.admin_settings to commerce_app;
  end if;
end $$;
