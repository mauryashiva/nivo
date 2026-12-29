import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  attributeDefinition,
  id,
  productAction,
  productFilter,
  productWrite,
  publishProblem,
} from '@nivo/types';
import { artDirectory } from '@/config/art';
import { AdminGuard } from '@/modules/admin/admin.service';
import { ProductRepository } from '@/modules/catalog/products.port';

@Controller('admin/products')
@UseGuards(AdminGuard)
export class ProductsController {
  constructor(@Inject(ProductRepository) private readonly products: ProductRepository) {}
  @Get('setup') setup() {
    return this.products.setup();
  }
  @Post('attributes') async define(@Body() body: unknown) {
    await this.products.define(attributeDefinition.parse(body));
    return { ok: true };
  }
  @Get() list(@Query() query: unknown) {
    return this.products.list(productFilter.parse(query));
  }
  @Get(':id') get(@Param('id') product: string) {
    return this.products.get(id.parse(product));
  }
  @Post() async save(@Body() body: unknown) {
    const { document, publish } = productWrite.parse(body);
    const issue = publish && publishProblem(document);
    if (issue) throw new BadRequestException(issue);
    for (const { src } of document.media) {
      if (src.startsWith('/api/art/') && !existsSync(join(artDirectory, src.slice(9))))
        throw new BadRequestException('Catalog image unavailable.');
    }
    await this.products.save(document, publish);
    return { ok: true };
  }
  @Post(':id/action') async action(@Param('id') product: string, @Body() body: unknown) {
    await this.products.action(id.parse(product), productAction.parse(body));
    return { ok: true };
  }
}
