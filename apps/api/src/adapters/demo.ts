import type { Credentials } from '@nivo/types';
import { CredentialsRejected, MissingRecord } from '@/common/errors';
import type { IdentityProvider, ObjectStorage } from '@/modules/ports';

export class MemoryStorage implements ObjectStorage {
  private readonly objects = new Map<string, Buffer>();
  async put(key: string, bytes: Buffer) {
    this.objects.set(key, bytes);
  }
  async get(key: string) {
    const value = this.objects.get(key);
    if (!value) throw new MissingRecord();
    return value;
  }
  async delete(key: string) {
    this.objects.delete(key);
  }
}
export class DemoIdentity implements IdentityProvider {
  async signIn({ email }: Credentials) {
    if (!['shopper@example.test', 'admin@example.test'].includes(email)) throw new CredentialsRejected();
    return { issuer: 'demo', subject: email, email };
  }
  async register() {
    throw new CredentialsRejected();
  }
}
