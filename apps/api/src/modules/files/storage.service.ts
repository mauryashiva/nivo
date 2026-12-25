import { randomUUID } from 'node:crypto';
import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import type { Asset, FileKind } from '@nivo/types';
import { MissingRecord } from '@/common/errors';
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
  ) {}
  async upload(owner: Owner, kind: FileKind, bytes: Buffer) {
    const product = 'adminId' in owner;
    if (product !== (kind === 'product')) throw new ForbiddenException();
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
      owner: product ? owner.adminId : owner.customerId,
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
  async read(file: Asset) {
    return this.storage.get(key(file));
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
