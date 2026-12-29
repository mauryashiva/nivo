import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  PayloadTooLargeException,
  ServiceUnavailableException,
  StreamableFile,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { type Asset, type FileKind, imageWidths, type UploadPlan } from '@nivo/types';
import { z } from 'zod';
import { MissingRecord } from '@/common/errors';
import { SETTINGS, type Settings } from '@/config/environment';
import { UploadTickets } from '@/modules/jobs/jobs.port';
import { AssetRepository, ObjectStorage } from '@/modules/ports';

function sniff(bytes: Buffer) {
  if (!Buffer.isBuffer(bytes)) return;
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP')
    return 'image/webp';
  if (bytes.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  if (bytes.toString('ascii', 4, 8) === 'ftyp') return 'video/mp4';
}
const key = (file: Asset) => `${file.kind}/${file.id}`;
type Owner = { adminId: string } | { customerId: string };
const staging = (id: string) => `staging/${id}`;
function ownerId(owner: Owner, kind: FileKind) {
  if ('adminId' in owner !== (kind === 'product')) throw new ForbiddenException();
  return 'adminId' in owner ? owner.adminId : owner.customerId;
}
function canManage(file: Asset, owner: Owner | null) {
  if (!owner) return false;
  if ('adminId' in owner) return file.kind === 'product';
  return file.kind !== 'product' && file.owner === owner.customerId;
}
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  constructor(
    @Inject(ObjectStorage) private readonly storage: ObjectStorage,
    @Inject(AssetRepository) private readonly assets: AssetRepository,
    @Inject(UploadTickets) private readonly tickets: UploadTickets,
    @Inject(SETTINGS) private readonly settings: Settings,
  ) {}
  async plan(owner: Owner, kind: FileKind, size: unknown): Promise<UploadPlan> {
    const user = ownerId(owner, kind);
    const bytes = z.number().int().positive().parse(size);
    if (bytes > this.settings.UPLOAD_MAX_BYTES)
      throw new PayloadTooLargeException('File exceeds the upload limit.');
    if (!this.settings.serverless) return { direct: false };
    if (!this.storage.signedUpload) throw new ServiceUnavailableException();
    const id = randomUUID();
    await this.tickets.create({ id, owner: user, kind, bytes });
    const url = await this.storage.signedUpload(staging(id));
    return { direct: true, id, url };
  }
  async complete(owner: Owner, id: string) {
    if (!this.settings.serverless) throw new MissingRecord();
    const product = 'adminId' in owner;
    const ticket = await this.tickets.consume(id, product ? owner.adminId : owner.customerId, product);
    if (!ticket) throw new MissingRecord();
    const bytes = await this.storage.get(staging(id), ticket.bytes);
    if (bytes.length !== ticket.bytes) throw new BadRequestException('Uploaded size changed.');
    // Copy validated bytes to a fresh private key. A staging URL can never replace a published file.
    return this.upload(owner, ticket.kind, bytes);
  }
  async cleanStaging(deadline: number) {
    if (!this.settings.serverless) return;
    for (const id of await this.tickets.expired()) {
      if (Date.now() >= deadline) break;
      try {
        await this.storage.delete(staging(id));
        await this.tickets.remove(id);
      } catch {
        this.logger.warn('Staged upload cleanup deferred.');
      }
    }
  }
  async upload(owner: Owner, kind: FileKind, bytes: Buffer) {
    const user = ownerId(owner, kind);
    if (bytes?.length > this.settings.UPLOAD_MAX_BYTES) throw new PayloadTooLargeException();
    const mime = sniff(bytes);
    if (
      !mime ||
      !(kind === 'video'
        ? mime === 'video/mp4'
        : kind === 'document'
          ? mime === 'application/pdf'
          : mime.startsWith('image/'))
    )
      throw new UnsupportedMediaTypeException('Unsupported file type.');
    const file = {
      id: randomUUID(),
      owner: user,
      kind,
      mime,
      size: bytes.length,
    };
    await this.storage.put(key(file), bytes, mime);
    try {
      await this.assets.add(file);
    } catch (error) {
      await this.clean(file);
      throw error;
    }
    return file;
  }
  async find(id: string, owner: Owner | null, modifying = false) {
    const file = await this.assets.find(id, !!owner && 'adminId' in owner);
    if (!file || ((modifying || file.kind !== 'product') && !canManage(file, owner)))
      throw new MissingRecord();
    return file;
  }
  async thumbnail(file: Asset, value: string) {
    if (file.kind !== 'product' || !file.mime.startsWith('image/')) throw new MissingRecord();
    const width = imageWidths.find((size) => String(size) === value);
    if (!width) throw new BadRequestException('Unsupported image width.');
    const { default: sharp } = await import('sharp');
    const bytes = await this.storage.get(key(file), this.settings.UPLOAD_MAX_BYTES);
    const image = await sharp(bytes, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(width, width, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer()
      .catch(() => {
        throw new UnsupportedMediaTypeException();
      });
    return new StreamableFile(image, { type: 'image/webp', length: image.length });
  }
  async download(file: Asset) {
    const content = this.storage.stream
      ? await this.storage.stream(key(file))
      : Readable.from([await this.storage.get(key(file))]);
    return new StreamableFile(content, {
      type: file.mime,
      disposition: file.kind === 'document' ? 'attachment' : 'inline',
    });
  }
  private async clean(file: Asset) {
    try {
      await this.storage.delete(key(file));
    } catch {
      this.logger.error(`Object cleanup required: ${key(file)}`);
      throw new Error('Object cleanup failed');
    }
  }
  async remove(id: string, owner: Owner) {
    const file = await this.find(id, owner, true);
    await this.assets.remove(id);
    await this.clean(file);
  }
}
