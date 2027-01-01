import type { Credentials } from '@nivo/types';
import { createClient } from '@supabase/supabase-js';
import { CredentialsRejected, ProviderFailure } from '@/common/errors';
import type { IdentityProvider } from '@/modules/ports';

export class SupabaseIdentity implements IdentityProvider {
  constructor(
    private readonly url: string,
    private readonly key: string,
    private readonly clientUrl: string | undefined,
  ) {}
  // Never reuse an SDK client carrying another request's auth state.
  private client() {
    return createClient(this.url, this.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  async signIn(input: Credentials) {
    const client = this.client();
    const { data, error } = await client.auth.signInWithPassword(input);
    if (error && (!error.status || error.status >= 500)) throw new ProviderFailure();
    if (!data.user?.email || error) throw new CredentialsRejected();
    const identity = { issuer: this.url, subject: data.user.id, email: data.user.email };
    // Our session is independent. Don't keep an unused provider refresh token alive.
    await client.auth.signOut({ scope: 'local' });
    return identity;
  }
  async register(input: Credentials) {
    const client = this.client();
    const { data, error } = await client.auth.signUp({
      email: input.email,
      password: input.password,
      options: { emailRedirectTo: this.clientUrl },
    });
    if (error && (!error.status || error.status >= 500)) throw new ProviderFailure();
    if (error) throw new CredentialsRejected();
    if (data.session) await client.auth.signOut({ scope: 'local' });
  }
}
