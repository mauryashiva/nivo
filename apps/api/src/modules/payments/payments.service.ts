import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { Confirmation, Methods, OrderRequest, PaymentSession, RefundInput } from '@nivo/types';
import { ProviderFailure } from '@/common/errors';
import { SETTINGS, type Settings } from '@/config/environment';
import {
  PaymentGateway,
  PaymentRepository,
  type Stored,
  type Switches,
} from '@/modules/payments/payments.port';
import { OrderRepository } from '@/modules/ports';

@Injectable()
export class PaymentsService implements OnModuleInit, OnModuleDestroy {
  constructor(
    @Inject(PaymentGateway) private readonly gateway: PaymentGateway | null,
    @Inject(PaymentRepository) readonly repo: PaymentRepository,
    @Inject(OrderRepository) private readonly orders: OrderRepository,
    @Inject(SETTINGS) private readonly settings: Settings,
  ) {}
  private timer?: NodeJS.Timeout;
  private running = false;
  onModuleInit() {
    this.timer = setInterval(() => void this.sweep(), 60000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  async methods(input?: Switches): Promise<Methods> {
    const codAvailable = this.settings.COD_ENABLED;
    const onlineAvailable = !!this.gateway && this.settings.ONLINE_PAYMENT_ENABLED;
    if (input && !((input.cod && codAvailable) || (input.online && onlineAvailable)))
      throw new BadRequestException('Keep at least one available payment method enabled.');
    const saved = await this.repo.settings(input);
    return {
      codAvailable,
      onlineAvailable,
      cod: saved.cod && codAvailable,
      online: saved.online && onlineAvailable,
      mode: this.gateway?.mode ?? null,
    };
  }
  private provider(order?: Stored) {
    const g = this.gateway;
    if (!g || (order && (order.provider !== g.provider || order.mode !== g.mode)))
      throw new ConflictException('This payment method is unavailable.');
    return g;
  }
  async start(user: string, request: OrderRequest) {
    if (!(await this.methods()).online) throw new ConflictException('Online payment is disabled.');
    const { mode, provider } = this.provider();
    const order = await this.orders.place(user, request, {
      mode,
      provider,
      minutes: this.settings.PAYMENT_HOLD_MINUTES,
    });
    return this.session(user, order.id);
  }
  async session(user: string, id: string, proof?: Confirmation): Promise<PaymentSession> {
    let record = await this.repo.find(id, user);
    const g = this.provider(record);
    let awaitingCapture = false;
    if (proof) {
      if (!record.gateway_order) throw new BadRequestException();
      g.check(record.gateway_order, proof);
    }
    if (record.status === 'pending' && record.gateway_order) {
      const rows = await g.payments(record.gateway_order);
      awaitingCapture = rows.some((payment) => payment.status === 'authorized');
      if (proof && !rows.some((p) => p.id === proof.paymentId)) throw new ProviderFailure();
      record = await this.repo.reconcile(id, rows);
    }
    if (record.status === 'pending' && record.expires && Date.parse(record.expires) <= Date.now()) {
      await this.repo.release(id);
      record = await this.repo.find(id, user);
    }
    if (record.status === 'pending' && !proof && !awaitingCapture && (await this.methods()).online) {
      if (!record.gateway_order) {
        try {
          record = await this.repo.attach(id, await g.create(record));
        } catch (e) {
          await this.repo.release(id, true);
          throw e;
        }
      }
      if (record.gateway_order)
        return {
          order: record,
          checkout: { provider: g.provider, key: g.key, reference: record.gateway_order },
        };
    }
    return { order: record };
  }
  async webhook(body: Buffer, headers: NodeJS.Dict<string | string[]>) {
    const g = this.provider();
    const event = g.notice(body, headers);
    if (event?.reference) {
      const order = await this.repo.byReference(event.reference);
      if (order && order.mode === g.mode && order.provider === g.provider)
        await this.repo.reconcile(order.id, await g.payments(event.reference), event.id);
    }
    if (event?.refundId) await this.repo.updateRefund(await g.refundStatus(event.refundId));
    return { ok: true };
  }
  async refund(input: RefundInput) {
    const g = this.provider();
    const saved = await this.repo.requestRefund(input, g.mode);
    if (saved.status === 'requested') {
      const result = await g.refund(input);
      if (result.amount !== input.amount || result.paymentId !== input.paymentId)
        throw new ProviderFailure();
      await this.repo.updateRefund({ ...result, receipt: input.id });
    }
    return { ok: true };
  }
  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      for (const order of await this.repo.due()) {
        try {
          if (order.gateway_order) {
            const g = this.provider(order);
            await this.repo.reconcile(order.id, await g.payments(order.gateway_order));
          }
        } catch {
          Logger.warn('Payment check deferred to webhook reconciliation', 'Payments');
        }
        await this.repo.release(order.id);
      }
      if (this.gateway) {
        for (const row of await this.repo.pendingRefunds(this.gateway.mode)) {
          try {
            if (row.reference)
              await this.repo.updateRefund(await this.gateway.refundStatus(row.reference));
            else await this.refund({ id: row.id, paymentId: row.paymentId, amount: row.amount });
          } catch {
            Logger.warn('Refund needs reconciliation', 'Payments');
          }
        }
      }
    } catch {
      Logger.warn('Payment reconciliation could not complete', 'Payments');
    } finally {
      this.running = false;
    }
  }
}
