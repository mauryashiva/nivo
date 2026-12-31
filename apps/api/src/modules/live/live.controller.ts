import { Controller, Get, Inject, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '@/modules/admin/admin.service';
import { AuthService } from '@/modules/auth/auth.service';
import { LiveService } from '@/modules/live/live.service';

@Controller()
export class LiveController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(LiveService) private readonly live: LiveService,
  ) {}

  @Get('admin/live')
  @UseGuards(AdminGuard)
  admin(@Query('connect') connect?: string) {
    return this.live.read('admin', connect === '1');
  }

  @Get('live')
  async customer(@Req() req: Request, @Query('connect') connect?: string) {
    const user = await this.auth.current(req);
    return this.live.read(user ? { customer: user.id } : 'public', connect === '1');
  }
}
