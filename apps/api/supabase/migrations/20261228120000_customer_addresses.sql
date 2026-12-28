create table commerce.addresses (
 id uuid primary key,
 account_id uuid not null references commerce.accounts(id) on delete cascade,
 details jsonb not null check (jsonb_typeof(details)='object'),
 is_default boolean not null default false,
 revision integer not null default 1 check (revision>0),
 created timestamptz not null default now()
);
create index addresses_by_account on commerce.addresses(account_id, created, id);
create unique index one_default_address on commerce.addresses(account_id) where is_default;
revoke all on commerce.addresses from public;
alter table commerce.addresses enable row level security;
do $$
begin
 if exists(select from pg_roles where rolname='commerce_app') then
   grant select,insert,update(details,is_default,revision),delete on commerce.addresses to commerce_app;
   create policy own_addresses on commerce.addresses to commerce_app
     using (account_id = nullif(current_setting('commerce.customer_id',true),'')::uuid)
     with check (account_id = nullif(current_setting('commerce.customer_id',true),'')::uuid);
 end if;
end $$;
