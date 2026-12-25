import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ProductRepository } from '@/modules/catalog/products.port';
import { ObjectStorage } from '@/modules/ports';
@Injectable()
export class CleanupService implements OnModuleDestroy, OnModuleInit {
  private timer?: NodeJS.Timeout;
  constructor(
    @Inject(ProductRepository) private readonly products: ProductRepository,
    @Inject(ObjectStorage) private readonly storage: ObjectStorage,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.sweep(), 15 * 60000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  async sweep() {
    try {
      for (const id of await this.products.claimCleanup()) {
        try {
          await this.storage.delete(`product/${id}`);
          await this.products.cleaned(id);
        } catch {
          Logger.warn('Product image removal queued for retry.', 'Storage');
        }
      }
    } catch {
      Logger.warn('Could not process expired gallery files.', 'Storage');
    }
  }
}
