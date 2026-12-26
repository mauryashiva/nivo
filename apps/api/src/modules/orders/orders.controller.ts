import { Body, ConflictException, Controller, Get, Inject, Post, Req } from '@nestjs/common';
import { orderRequest } from '@nivo/types';
import type { Request } from 'express';
import { AuthService } from '@/modules/auth/auth.service';
import { PaymentsService } from '@/modules/payments/payments.service';
import { OrderRepository } from '@/modules/ports';

@Controller('orders')
export class OrdersController {
  constructor(
    @Inject(OrderRepository) private readonly orders: OrderRepository,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}
  @Post() async place(@Req() req: Request, @Body() body: unknown) {
    const user = await this.auth.require(req);
    if (!(await this.payments.methods()).cod)
      throw new ConflictException('Cash on delivery is disabled.');
    return this.orders.place(user.id, orderRequest.parse(body));
  }
  @Get() async history(@Req() req: Request) {
    return this.orders.history((await this.auth.require(req)).id);
  }
}
