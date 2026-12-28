import { timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Get,
  Headers,
  Inject,
  NotFoundException,
  Param,
  UnauthorizedException,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { SETTINGS, type Settings } from '@/config/environment';
import { JobsService } from '@/modules/jobs/jobs.service';

@Controller('jobs')
export class JobsController {
  constructor(
    @Inject(SETTINGS) private readonly settings: Settings,
    @Inject(JobsService) private readonly jobs: JobsService,
  ) {}
  @Get(':job')
  @SkipThrottle()
  run(@Param('job') job: string, @Headers('authorization') auth?: string) {
    const { cronSecret } = this.settings;
    if (!cronSecret || (job !== 'payments' && job !== 'cleanup')) throw new NotFoundException();
    const expected = Buffer.from(`Bearer ${cronSecret}`);
    const actual = Buffer.from(auth ?? '');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
      throw new UnauthorizedException();
    return this.jobs.run(job);
  }
}
