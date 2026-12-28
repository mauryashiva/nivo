import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { SETTINGS, type Settings } from '@/config/environment';
import { CleanupService } from '@/modules/files/cleanup.service';
import { JobLeases, type JobName } from '@/modules/jobs/jobs.port';
import { PaymentsService } from '@/modules/payments/payments.service';

@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly running = new Set<JobName>();
  constructor(
    @Inject(SETTINGS) private readonly settings: Settings,
    @Inject(JobLeases) private readonly leases: JobLeases,
    @Inject(PaymentsService) private readonly payments: PaymentsService,
    @Inject(CleanupService) private readonly cleanup: CleanupService,
  ) {}
  onModuleInit() {
    if (this.settings.serverless) return;
    for (const [job, minutes] of [
      ['payments', 1],
      ['cleanup', 15],
    ] as const) {
      this.timers.push(
        setInterval(
          () => void this.run(job).catch(() => Logger.warn(`Scheduled ${job} failed`, 'Jobs')),
          minutes * 60000,
        ).unref(),
      );
    }
  }
  onModuleDestroy() {
    for (const timer of this.timers) clearInterval(timer);
  }
  async run(job: JobName) {
    if (this.running.has(job)) return { skipped: true };
    this.running.add(job);
    const token = randomUUID();
    try {
      if (this.settings.serverless && !(await this.leases.acquire(job, token))) return { skipped: true };
      try {
        // Stop starting new work before the function timeout. Retries resume from the database.
        const deadline = this.settings.serverless ? Date.now() + 210000 : Infinity;
        if (job === 'payments') await this.payments.sweep(deadline);
        else await this.cleanup.sweep(deadline);
        return { skipped: false };
      } finally {
        if (this.settings.serverless) await this.leases.release(job, token);
      }
    } finally {
      this.running.delete(job);
    }
  }
}
