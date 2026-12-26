alter table commerce.orders
 add column status text not null default 'cod' check(status in ('cod','pending','paid','expired','review','refunded')),
 add column provider text, add column mode text check(mode in ('test','live')),
 add column gateway_order text unique, add column expires timestamptz,
 add column fulfillment text not null default 'received' check(fulfillment in ('received','processing','shipped','delivered'));
create index orders_pending on commerce.orders(expires) where status='pending';
create table commerce.payment_settings (
 singleton boolean primary key default true check(singleton),
 cod boolean not null default true, online boolean not null default true
);
insert into commerce.payment_settings default values;
create table commerce.payments (
 id text primary key, order_id uuid not null references commerce.orders,
 amount bigint not null check(amount>0), status text not null,
 updated timestamptz not null default now()
);
create index payments_order on commerce.payments(order_id);
create table commerce.payment_events (
 id text primary key, order_id uuid not null references commerce.orders,
 created timestamptz not null default now()
);
create index events_order on commerce.payment_events(order_id);
create table commerce.refunds (
 id uuid primary key, payment_id text not null references commerce.payments,
 gateway_refund text unique, amount bigint not null check(amount>0),
 status text not null check(status in ('requested','pending','processed','failed')),
 created timestamptz not null default now()
);
create index refunds_payment on commerce.refunds(payment_id);
do $$
begin
 if exists(select from pg_roles where rolname='commerce_app') then
   grant update(status,gateway_order,fulfillment) on commerce.orders to commerce_app;
   grant select,update(cod,online) on commerce.payment_settings to commerce_app;
   grant select,insert,update(status,updated) on commerce.payments to commerce_app;
   grant select,insert on commerce.payment_events to commerce_app;
   grant select,insert,update(gateway_refund,status) on commerce.refunds to commerce_app;
 end if;
end $$;
