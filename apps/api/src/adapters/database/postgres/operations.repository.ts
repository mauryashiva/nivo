import type { Database } from '@/adapters/database/postgres/connection';
import type { JobLeases, JobName, Ticket, UploadTickets } from '@/modules/jobs/jobs.port';

export class Operations implements JobLeases, UploadTickets {
  constructor(private readonly db: Database) {}
  async acquire(job: JobName, token: string) {
    const result = await this.db.rows(
      `insert into commerce.job_leases as lease(name,token,expires)
 values($1,$2,now()+interval '6 minutes')
 on conflict(name) do update set token=excluded.token,expires=excluded.expires
 where lease.expires<=now() returning name`,
      [job, token],
    );
    return result.length === 1;
  }
  async release(job: JobName, token: string) {
    await this.db.rows('delete from commerce.job_leases where name=$1 and token=$2', [job, token]);
  }
  async create(t: Ticket) {
    await this.db.rows(
      'insert into commerce.upload_tickets(id,owner_id,kind,bytes) values($1,$2,$3,$4)',
      [t.id, t.owner, t.kind, t.bytes],
    );
  }
  async consume(id: string, owner: string, product: boolean) {
    const [ticket] = await this.db.rows<Ticket>(
      `update commerce.upload_tickets set used=true
 where id=$1 and owner_id=$2 and (kind='product')=$3 and not used and expires>now()
 returning id,owner_id as owner,kind,bytes`,
      [id, owner, product],
    );
    return ticket;
  }
  async expired() {
    return (
      await this.db.rows<{ id: string }>(
        'select id from commerce.upload_tickets where cleanup_at<=now() order by cleanup_at limit 100',
      )
    ).map((row) => row.id);
  }
  async remove(id: string) {
    await this.db.rows('delete from commerce.upload_tickets where id=$1', [id]);
  }
}
