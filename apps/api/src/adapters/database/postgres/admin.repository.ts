import { randomUUID } from 'node:crypto';
import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import {
  type AdminProfile,
  type AdminSummary,
  type AdminUser,
  adminPageSize,
  type Order,
} from '@nivo/types';
import type { Database, Query } from '@/adapters/database/postgres/connection';
import { receipt } from '@/adapters/database/postgres/repositories';
import { MissingRecord } from '@/common/errors';
import type { AdminRecord, AdminRepository, Registration } from '@/modules/admin/admin.ports';

const fields = `u.id,u.first_name as "firstName",u.last_name as "lastName",u.email,u.username,u.phone,u.active`;
const params = (data: AdminProfile) => [
  data.firstName,
  data.lastName,
  data.email,
  data.username,
  `+91${data.phone}`,
];
const invalidCode = () => new ForbiddenException('Signup is closed or this code is invalid or expired.');
async function write(tx: Query, sql: string, values: unknown[]) {
  try {
    const [user] = await tx.rows<AdminUser>(sql, values);
    if (!user) throw new MissingRecord();
    return user;
  } catch (error) {
    if ((error as { code?: string }).code === '23505')
      throw new ConflictException('That username, email or mobile number is already in use.');
    throw error;
  }
}

export class Admins implements AdminRepository {
  constructor(private readonly db: Database) {}
  async registration(tx: Query = this.db, lock = false) {
    if (lock) await tx.rows('select singleton from commerce.admin_settings for update');
    const [state] =
      await tx.rows<Registration>(`select signup,not exists(select from commerce.admin_users) as initial
   from commerce.admin_settings where singleton`);
    if (!state) throw new Error('Admin settings missing');
    return state;
  }
  async toggle(enabled: boolean) {
    await this.db.transaction(async (tx) => {
      await tx.rows('update commerce.admin_settings set signup=$1 where singleton', [enabled]);
      if (!enabled) await tx.rows('delete from commerce.admin_invitations where not initial');
    });
  }
  async invite(hash: string, initial: boolean, expires: Date) {
    await this.db.transaction(async (tx) => {
      const state = await this.registration(tx, true);
      if (state.initial !== initial || (!initial && !state.signup)) throw invalidCode();
      await tx.rows('delete from commerce.admin_invitations where initial or expires<=now()');
      await tx.rows('insert into commerce.admin_invitations values($1,$2,$3)', [
        hash,
        initial,
        expires.toISOString(),
      ]);
    });
  }
  async create(data: AdminProfile, passwordHash: string, codeHash?: string) {
    return this.db.transaction(async (tx) => {
      if (codeHash !== undefined) {
        const state = await this.registration(tx, true);
        if (!state.initial && !state.signup) throw invalidCode();
        const used = await tx.rows(
          'delete from commerce.admin_invitations where hash=$1 and initial=$2 and expires>now() returning hash',
          [codeHash, state.initial],
        );
        if (!used.length) throw invalidCode();
      }
      return write(
        tx,
        `insert into commerce.admin_users as u(first_name,last_name,email,username,phone,id,password_hash)
    values($1,$2,$3,$4,$5,$6,$7) returning ${fields}`,
        [...params(data), randomUUID(), passwordHash],
      );
    });
  }
  edit(id: string, data: AdminProfile) {
    return write(
      this.db,
      `update commerce.admin_users u set first_name=$1,last_name=$2,email=$3,username=$4,phone=$5 where id=$6 returning ${fields}`,
      [...params(data), id],
    );
  }
  async directory(q: string, page: number) {
    const filter = `from commerce.admin_users u where strpos(lower(concat_ws(' ',first_name,last_name,username,email,phone)),lower($1))>0`;
    const [users, count, state] = await Promise.all([
      this.db.rows<AdminUser>(`select ${fields} ${filter} order by created desc,id limit $2 offset $3`, [
        q,
        adminPageSize,
        (page - 1) * adminPageSize,
      ]),
      this.db.rows<{ total: number }>(`select count(*)::int total ${filter}`, [q]),
      this.registration(),
    ]);
    return { users, total: count[0]?.total ?? 0, signup: state.signup };
  }
  async credentials(identifier: string) {
    return (
      await this.db.rows<AdminRecord>(
        `select ${fields}, password_hash as "passwordHash" from commerce.admin_users u where email=$1 or username=$1`,
        [identifier],
      )
    )[0];
  }
  async issue(user: AdminRecord, hash: string, expires: Date) {
    return this.db.transaction(async (tx) => {
      const [current] = await tx.rows<AdminUser>(
        `select ${fields} from commerce.admin_users u where id=$1 and active and password_hash=$2 for update`,
        [user.id, user.passwordHash],
      );
      if (!current) throw new UnauthorizedException('Sign in again.');
      await tx.rows('delete from commerce.admin_sessions where expires<=now()');
      await tx.rows('insert into commerce.admin_sessions values($1,$2,$3)', [
        hash,
        user.id,
        expires.toISOString(),
      ]);
      return current;
    });
  }
  async current(id: string, hash: string) {
    return (
      (
        await this.db.rows<AdminUser>(
          `select ${fields} from commerce.admin_users u join commerce.admin_sessions s on u.id=s.admin_id where u.id=$1 and u.active and s.hash=$2 and expires>now()`,
          [id, hash],
        )
      )[0] ?? null
    );
  }
  async revoke(hash: string) {
    await this.db.rows('delete from commerce.admin_sessions where hash=$1', [hash]);
  }
  async password(id: string, hash: string, previous?: string) {
    await this.db.transaction(async (tx) => {
      const changed = await tx.rows(
        'update commerce.admin_users set password_hash=$2 where id=$1 and ($3::text is null or password_hash=$3) returning id',
        [id, hash, previous ?? null],
      );
      if (!changed.length) throw new ConflictException('The account changed. Please retry.');
      await tx.rows('delete from commerce.admin_sessions where admin_id=$1', [id]);
    });
  }
  async status(actor: string, id: string, active: boolean) {
    await this.db.transaction(async (tx) => {
      // Serialize changes so two admins cannot simultaneously disable each other.
      await tx.rows('select singleton from commerce.admin_settings for update');
      const updated = await tx.rows(
        'update commerce.admin_users set active=$2 where id=$1 and id<>$3 and exists(select from commerce.admin_users where id=$3 and active) returning id',
        [id, active, actor],
      );
      if (!updated.length) throw new ForbiddenException('Cannot change this account status.');
      if (!active) await tx.rows('delete from commerce.admin_sessions where admin_id=$1', [id]);
    });
  }
  async summary() {
    const [summary] =
      await this.db.rows<AdminSummary>(`select (select count(*)::int from commerce.products) products,
   (select count(*)::int from commerce.categories) categories,(select count(*)::int from commerce.orders) orders,
   (select count(*)::int from commerce.admin_users where active) users`);
    if (!summary) throw new MissingRecord();
    return summary;
  }
  orders(page: number) {
    return this.db.rows<Order>(
      `select ${receipt},address from commerce.orders order by created desc,id limit $1 offset $2`,
      [adminPageSize, (page - 1) * adminPageSize],
    );
  }
}
