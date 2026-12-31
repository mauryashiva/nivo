-- Private monotonic revisions. No customer records or messages are copied here.
create table commerce.live_versions (
  topic text primary key,
  revision bigint not null default 1
);
revoke all on commerce.live_versions from public;
do $$
begin
  if exists(select from pg_roles where rolname='commerce_app') then
    grant select on commerce.live_versions to commerce_app;
  end if;
end $$;

-- Commit the invalidation with its write, including webhooks and expiry jobs.
create function commerce.bump_live_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into commerce.live_versions as v(topic) values (tg_argv[0])
    on conflict (topic) do update set revision = v.revision + 1;
  if tg_table_name = 'orders' then
    insert into commerce.live_versions as v(topic) values (new.account_id::text)
      on conflict (topic) do update set revision = v.revision + 1;
  end if;
  return null;
end $$;
revoke all on function commerce.bump_live_version() from public;

create trigger order_created after insert on commerce.orders
  for each row execute function commerce.bump_live_version('orders');
create trigger order_changed after update of status,fulfillment on commerce.orders
  for each row when (old.status is distinct from new.status or old.fulfillment is distinct from new.fulfillment)
  execute function commerce.bump_live_version('orders');
create trigger payment_created after insert on commerce.payments
  for each row execute function commerce.bump_live_version('payments');
create trigger payment_changed after update of status on commerce.payments
  for each row when (old.status is distinct from new.status) execute function commerce.bump_live_version('payments');
create trigger refund_changed after insert or update on commerce.refunds
  for each row execute function commerce.bump_live_version('payments');
create trigger checkout_changed after update on commerce.payment_settings
  for each row execute function commerce.bump_live_version('methods');
create trigger admin_changed after insert or update or delete on commerce.admin_users
  for each row execute function commerce.bump_live_version('staff');
create trigger signup_changed after update on commerce.admin_settings
  for each row execute function commerce.bump_live_version('staff');
