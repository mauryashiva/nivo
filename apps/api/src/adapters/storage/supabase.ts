import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';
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
  async signedUpload(key: string) {
    const { data, error } = await this.bucket.createSignedUploadUrl(key, { upsert: false });
    if (error || !data) throw new ProviderFailure();
    return data.signedUrl;
  }
  async stream(key: string) {
    const { data, error } = await this.bucket.download(key).asStream();
    if (error || !data) throw new ProviderFailure();
    return Readable.fromWeb(data as ReadableStream<Uint8Array>);
  }
  async get(key: string, maxBytes = Infinity) {
    const stream = await this.stream(key);
    const chunks: Uint8Array[] = [];
    let total = 0;
    for await (const value of stream) {
      total += value.byteLength;
      if (total > maxBytes) throw new ProviderFailure();
      chunks.push(value);
    }
    return Buffer.concat(chunks, total);
  }
  async delete(key: string) {
    const { error } = await this.bucket.remove([key]);
    if (error) throw new ProviderFailure();
  }
}
