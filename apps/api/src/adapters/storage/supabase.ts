import { createClient } from '@supabase/supabase-js';
import { ProviderFailure } from '@/common/errors';
import type { ObjectStorage } from '@/modules/ports';
export class SupabaseStorage implements ObjectStorage {
  private readonly bucket;
  constructor(url: string, secret: string, bucket: string) {
    this.bucket = createClient(url, secret, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }).storage.from(bucket);
  }
  async put(key: string, bytes: Buffer, mime: string) {
    const { error } = await this.bucket.upload(key, bytes, { contentType: mime, upsert: false });
    if (error) throw new ProviderFailure();
  }
  async get(key: string) {
    const { data, error } = await this.bucket.download(key);
    if (error) throw new ProviderFailure();
    return Buffer.from(await data.arrayBuffer());
  }
  async delete(key: string) {
    const { error } = await this.bucket.remove([key]);
    if (error) throw new ProviderFailure();
  }
}
