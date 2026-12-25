import { randomUUID } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { AdminCreate, AdminUser } from '@nivo/types';
import { parse, serialize } from 'cookie';
import type { Request, Response } from 'express';
import { SETTINGS, type Settings } from '@/config/environment';
import { AdminRepository, AdminTokens } from '@/modules/admin/admin.ports';
import { digest, hashPassword, invitationCode, matchesPassword } from '@/modules/admin/password';

export type AdminRequest = Request & { admin: AdminUser };
@Injectable()
export class AdminService {
  constructor(
    @Inject(AdminRepository) readonly admins: AdminRepository,
    @Inject(AdminTokens) private readonly tokens: AdminTokens,
    @Inject(SETTINGS) readonly settings: Settings,
  ) {}
  private get name() {
    return this.settings.NODE_ENV === 'production' ? '__Secure-nivo-admin' : 'nivo-admin';
  }
  private cookie(res: Response, value: string) {
    res.setHeader(
      'Set-Cookie',
      serialize(this.name, value, {
        httpOnly: true,
        secure: this.settings.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/api/admin',
        maxAge: value ? this.settings.admin.ADMIN_JWT_TTL_SECONDS : 0,
      }),
    );
  }
  private async ticket(req: Request) {
    const token = parse(req.headers.cookie ?? '')[this.name];
    return token ? this.tokens.verify(token) : null;
  }
  async current(req: Request) {
    const ticket = await this.ticket(req);
    return ticket ? this.admins.current(ticket.userId, digest(ticket.sessionId)) : null;
  }
  async login(identifier: string, password: string, req: Request, res: Response) {
    const user = await this.admins.credentials(identifier);
    const valid = await matchesPassword(password, user?.passwordHash);
    if (!user?.active || !valid)
      throw new UnauthorizedException('Check your username or email and password.');
    const old = await this.ticket(req);
    if (old) await this.admins.revoke(digest(old.sessionId));
    const sessionId = randomUUID();
    const expires = new Date(Date.now() + this.settings.admin.ADMIN_JWT_TTL_SECONDS * 1000);
    const jwt = await this.tokens.sign({ userId: user.id, sessionId }, expires);
    const profile = await this.admins.issue(user, digest(sessionId), expires);
    this.cookie(res, jwt);
    return profile;
  }
  async logout(req: Request, res: Response) {
    const ticket = await this.ticket(req);
    if (ticket) await this.admins.revoke(digest(ticket.sessionId));
    this.cookie(res, '');
    return { ok: true };
  }
  async register(data: AdminCreate, code: string) {
    const state = await this.admins.registration();
    if (!state.signup && !state.initial) throw new ForbiddenException('Admin signup is off.');
    await this.admins.create(data, await hashPassword(data.password), digest(code));
    return { ok: true };
  }
  async invite() {
    const code = invitationCode();
    await this.admins.invite(digest(code), false, new Date(Date.now() + 24 * 3600000));
    return { code };
  }
  async change(user: AdminUser, currentPassword: string, password: string, res: Response) {
    const record = await this.admins.credentials(user.username);
    if (
      !record ||
      record.id !== user.id ||
      !(await matchesPassword(currentPassword, record.passwordHash))
    )
      throw new ForbiddenException('Current password is incorrect.');
    await this.admins.password(user.id, await hashPassword(password), record.passwordHash);
    this.cookie(res, '');
    return { ok: true };
  }
}
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(@Inject(AdminService) private readonly auth: AdminService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AdminRequest>();
    const user = await this.auth.current(req);
    if (!user) throw new UnauthorizedException('Please sign in to the admin panel.');
    req.admin = user;
    return true;
  }
}
