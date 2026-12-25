import {
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
  Query,
  Req,
  StreamableFile,
} from '@nestjs/common';
import { fileKind } from '@nivo/types';
import type { Request } from 'express';
import { z } from 'zod';
import { AuthService } from '@/modules/auth/auth.service';
import { StorageService } from '@/modules/files/storage.service';
@Controller('files')
export class FilesController {
  constructor(
    @Inject(StorageService) private readonly files: StorageService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}
  @Post() async upload(@Req() req: Request, @Query('kind') kind: string) {
    return this.files.upload(
      { customerId: (await this.auth.require(req)).id },
      fileKind.parse(kind),
      req.body,
    );
  }
  @Get(':id') async download(@Req() req: Request, @Param('id') id: string) {
    const user = await this.auth.current(req);
    const file = await this.files.find(z.uuid().parse(id), user ? { customerId: user.id } : null);
    return new StreamableFile(await this.files.read(file), {
      type: file.mime,
      length: file.size,
      disposition: file.kind === 'document' ? 'attachment' : 'inline',
    });
  }
  @Delete(':id') async remove(@Req() req: Request, @Param('id') id: string) {
    await this.files.remove(z.uuid().parse(id), { customerId: (await this.auth.require(req)).id });
    return { ok: true };
  }
}
