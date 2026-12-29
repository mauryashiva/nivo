import { Body, Controller, Delete, Get, Inject, Param, Post, Query, Req, Res } from '@nestjs/common';
import { fileKind } from '@nivo/types';
import type { Request, Response } from 'express';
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
  @Post('uploads') async plan(
    @Req() req: Request,
    @Body('kind') kind: unknown,
    @Body('size') size: unknown,
  ) {
    return this.files.plan(
      { customerId: (await this.auth.require(req)).id },
      fileKind.parse(kind),
      size,
    );
  }
  @Post('uploads/:id') async complete(@Req() req: Request, @Param('id') id: string) {
    return this.files.complete({ customerId: (await this.auth.require(req)).id }, z.uuid().parse(id));
  }
  @Get(':id') async download(
    @Req() req: Request,
    @Param('id') id: string,
    @Query('width') width: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (width !== undefined) {
      // Always resolve without a session. Only published product assets pass this lookup.
      const file = await this.files.find(z.uuid().parse(id), null);
      const image = await this.files.thumbnail(file, width);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.setHeader('CDN-Cache-Control', 'public, max-age=3600');
      return image;
    }
    const user = await this.auth.current(req);
    const file = await this.files.find(z.uuid().parse(id), user ? { customerId: user.id } : null);
    return this.files.download(file);
  }
  @Delete(':id') async remove(@Req() req: Request, @Param('id') id: string) {
    await this.files.remove(z.uuid().parse(id), { customerId: (await this.auth.require(req)).id });
    return { ok: true };
  }
}
