import { z } from 'zod';
import type { AdminTicket, AdminTokens } from '@/modules/admin/admin.ports';

const issuer = 'nivo-api';
const audience = 'nivo-admin';
const algorithm = 'HS256';

export class AdminJwt implements AdminTokens {
  private readonly key: Uint8Array;
  constructor(secret: string) {
    this.key = new TextEncoder().encode(secret);
  }
  async sign(ticket: AdminTicket, expires: Date) {
    const { SignJWT } = await import('jose');
    return new SignJWT({})
      .setProtectedHeader({ alg: algorithm, typ: 'JWT' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setSubject(ticket.userId)
      .setJti(ticket.sessionId)
      .setIssuedAt()
      .setExpirationTime(Math.floor(expires.getTime() / 1000))
      .sign(this.key);
  }
  async verify(token: string) {
    const { jwtVerify } = await import('jose');
    try {
      const { payload } = await jwtVerify(token, this.key, {
        issuer,
        audience,
        typ: 'JWT',
        algorithms: [algorithm],
        requiredClaims: ['exp', 'iat', 'sub', 'jti'],
      });
      return { userId: z.uuid().parse(payload.sub), sessionId: z.uuid().parse(payload.jti) };
    } catch {
      return null;
    }
  }
}
