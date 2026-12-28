import { Inject, Injectable, Logger } from '@nestjs/common';
import { ProductRepository } from '@/modules/catalog/products.port';
import { StorageService } from '@/modules/files/storage.service';
import { ObjectStorage } from '@/modules/ports';
@Injectable()
export class CleanupService {
  constructor(
    @Inject(ProductRepository) private readonly products: ProductRepository,
    @Inject(ObjectStorage) private readonly storage: ObjectStorage,
    @Inject(StorageService) private readonly files: StorageService,
  ) {}
  async sweep(deadline: number) {
    for (const id of await this.products.claimCleanup()) {
      if (Date.now() >= deadline) break;
      try {
        await this.storage.delete(`product/${id}`);
        await this.products.cleaned(id);
      } catch {
        Logger.warn('Product image removal queued for retry.', 'Storage');
      }
    }
    await this.files.cleanStaging(deadline);
  }
}
