import { Body, Controller, Get, Inject, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { confirmation, methodSettings, orderRequest, refundInput } from '@nivo/types';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '@/modules/admin/admin.service';
import { AuthService } from '@/modules/auth/auth.service';
import { PaymentsService } from '@/modules/payments/payments.service';
@Controller('payments')
export class PaymentsController {
  constructor(
    @Inject(PaymentsService) private readonly service: PaymentsService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}
  @Get('methods') async methods() {
    const { cod, online, mode } = await this.service.methods();
    return { cod, online, mode };
  }
  @Post('start') async start(@Req() req: Request, @Body() body: unknown) {
    return this.service.start((await this.auth.require(req)).id, orderRequest.parse(body));
  }
  @Post(':id/resume') async resume(@Req() req: Request, @Param('id') id: string) {
    return this.service.session((await this.auth.require(req)).id, z.uuid().parse(id));
  }
  @Post(':id/verify') async verify(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    return this.service.session(
      (await this.auth.require(req)).id,
      z.uuid().parse(id),
      confirmation.parse(body),
    );
  }
  @Post('webhook') webhook(@Req() req: Request) {
    return this.service.webhook(req.body, req.headers);
  }
}
@Controller('admin/payments')
@UseGuards(AdminGuard)
export class AdminPaymentsController {
  constructor(@Inject(PaymentsService) private readonly service: PaymentsService) {}
  @Get('methods') methods() {
    return this.service.methods();
  }
  @Post('methods') set(@Body() body: unknown) {
    return this.service.methods(methodSettings.parse(body));
  }
  @Get() list(@Query('page') page: string, @Query('refunds') refunds: string) {
    return this.service.repo.ledger(
      z.coerce
        .number()
        .int()
        .min(1)
        .max(100000)
        .parse(page ?? 1),
      refunds === 'true',
    );
  }
  @Post('refund') refund(@Body() body: unknown) {
    return this.service.refund(refundInput.parse(body));
  }
  @Post(':id/advance') async advance(@Param('id') id: string, @Body('from') from: unknown) {
    await this.service.repo.advance(
      z.uuid().parse(id),
      z.enum(['received', 'processing', 'shipped']).parse(from),
    );
    return { ok: true };
  }
}
