-- Serverless workers don't share process memory. Keep locks and upload ownership in Postgres.
create table commerce.job_leases (
 name text primary key,
 token uuid not null,
 expires timestamptz not null
);
create table commerce.upload_tickets (
 id uuid primary key,
 owner_id uuid not null,
 kind text not null check(kind in ('product','avatar','document','video')),
 bytes integer not null check(bytes>0),
 used boolean not null default false,
 expires timestamptz not null default now()+interval '20 minutes',
 cleanup_at timestamptz not null default now()+interval '3 hours'
);
create index tickets_cleanup on commerce.upload_tickets(cleanup_at);
revoke all on commerce.job_leases,commerce.upload_tickets from public;
alter table commerce.job_leases enable row level security;
alter table commerce.upload_tickets enable row level security;
do $$
begin
 if exists(select from pg_roles where rolname='commerce_app') then
   grant select,insert,update,delete on commerce.job_leases,commerce.upload_tickets to commerce_app;
   create policy job_runner on commerce.job_leases to commerce_app using (true) with check (true);
   create policy upload_runner on commerce.upload_tickets to commerce_app using (true) with check (true);
 end if;
end $$;
