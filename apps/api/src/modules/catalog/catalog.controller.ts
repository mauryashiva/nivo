import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { catalogQuery, id } from '@nivo/types';
import { MissingRecord } from '@/common/errors';
import { CatalogRepository } from '@/modules/ports';

@Controller('catalog')
export class CatalogController {
  constructor(@Inject(CatalogRepository) private readonly catalog: CatalogRepository) {}
  @Get() list(@Query() query: unknown) {
    return this.catalog.list(catalogQuery.parse(query));
  }
  @Get('browse/cards') cards(@Query() query: unknown) {
    return this.catalog.cards(catalogQuery.parse(query));
  }
  @Get('browse/categories') categories() {
    return this.catalog.categories();
  }
  @Get('changes/version') async version() {
    return { version: await this.catalog.version() };
  }
  @Get(':id') async detail(@Param('id') slug: string) {
    const product = await this.catalog.product(id.parse(slug));
    if (!product) throw new MissingRecord();
    return product;
  }
}
