import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Credentials } from '@nivo/types';
import { parse, serialize } from 'cookie';
import type { Request, Response } from 'express';
import { SETTINGS, type Settings } from '@/config/environment';
import { AccountRepository, IdentityProvider } from '@/modules/ports';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    @Inject(IdentityProvider) private readonly identity: IdentityProvider,
    @Inject(AccountRepository) private readonly accounts: AccountRepository,
    @Inject(SETTINGS) readonly settings: Settings,
  ) {}
  private name() {
    return this.settings.NODE_ENV === 'production' ? '__Host-nivo' : 'nivo';
  }
  private session(req: Request) {
    const token = parse(req.headers.cookie ?? '')[this.name()];
    return token ? hash(token) : null;
  }
  private cookie(res: Response, token: string) {
    res.setHeader(
      'Set-Cookie',
      serialize(this.name(), token, {
        httpOnly: true,
        secure: this.settings.NODE_ENV === 'production',
        path: '/',
        sameSite: 'lax',
        maxAge: token ? this.settings.SESSION_TTL_SECONDS : 0,
      }),
    );
  }
  async login(input: Credentials, req: Request, res: Response) {
    const identity = await this.identity.signIn(input);
    const token = randomBytes(32).toString('hex');
    const old = this.session(req);
    if (old) await this.accounts.revoke(old);
    const user = await this.accounts.issue(
      identity,
      hash(token),
      new Date(Date.now() + this.settings.SESSION_TTL_SECONDS * 1000),
    );
    this.cookie(res, token);
    return user;
  }
  async logout(req: Request, res: Response) {
    const id = this.session(req);
    if (id) await this.accounts.revoke(id);
    this.cookie(res, '');
  }
  register(input: Credentials) {
    return this.identity.register(input);
  }
  async current(req: Request) {
    const id = this.session(req);
    return id ? this.accounts.find(id) : null;
  }
  async require(req: Request) {
    const user = await this.current(req);
    if (!user) throw new UnauthorizedException('Sign in to continue.');
    return user;
  }
}
