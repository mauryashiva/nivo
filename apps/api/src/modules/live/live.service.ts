import { createHmac } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { LiveSnapshot } from '@nivo/types';
import { z } from 'zod';
import { SETTINGS, type Settings } from '@/config/environment';
import { type Audience, VersionRepository } from '@/modules/live/live.port';

const issuer = 'nivo-live';
const scope = z.union([z.literal('admin'), z.literal('public'), z.object({ customer: z.uuid() })]);

@Injectable()
export class LiveService {
  private readonly key: Buffer;
  constructor(
    @Inject(SETTINGS) private readonly settings: Settings,
    @Inject(VersionRepository) private readonly versions: VersionRepository,
  ) {
    // Derive a separate signing key. Socket tickets cannot authenticate API requests.
    this.key = createHmac('sha256', settings.admin.ADMIN_JWT_SECRET).update('nivo/live/v1').digest();
  }

  async read(audience: Audience, connect: boolean): Promise<LiveSnapshot> {
    const read = await this.versions.snapshot([audience]);
    const snapshot: LiveSnapshot = {
      versions: read(audience),
      pollMs:
        audience === 'admin'
          ? this.settings.REALTIME_ADMIN_POLL_MS
          : this.settings.REALTIME_CUSTOMER_POLL_MS,
    };
    if (connect && this.settings.REALTIME_PROVIDER === 'websocket') {
      const { SignJWT } = await import('jose');
      snapshot.ticket = await new SignJWT({ scope: audience })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setIssuedAt()
        .setIssuer(issuer)
        .setAudience('socket')
        .setExpirationTime('30s')
        .sign(this.key);
    }
    return snapshot;
  }

  async verify(ticket: string, origin: string) {
    const { jwtVerify } = await import('jose');
    const { payload } = await jwtVerify(ticket, this.key, {
      algorithms: ['HS256'],
      issuer,
      audience: 'socket',
      typ: 'JWT',
      requiredClaims: ['exp', 'iat'],
    });
    const audience = scope.parse(payload.scope);
    const allowed = audience === 'admin' ? this.settings.ADMIN_ORIGINS : this.settings.WEB_ORIGINS;
    if (!allowed.includes(origin)) throw new Error('Untrusted socket origin');
    return audience;
  }
}
