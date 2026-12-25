import { Body, Controller, Get, Inject, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { credentials } from '@nivo/types';
import type { Request, Response } from 'express';
import { AuthService } from '@/modules/auth/auth.service';

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}
  @Get('session') async session(@Req() req: Request) {
    return { user: await this.auth.current(req), demo: this.auth.settings.demo };
  }
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('login')
  login(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Body() body: unknown) {
    return this.auth.login(credentials.parse(body), req, res);
  }
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('register')
  async register(@Body() body: unknown) {
    await this.auth.register(credentials.parse(body));
    return { ok: true };
  }
  @Post('logout') async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req, res);
    return { ok: true };
  }
}
