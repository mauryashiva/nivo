import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  adjustment,
  adminChange,
  adminCreate,
  adminCredentials,
  adminPassword,
  adminProfile,
  adminQuery,
  adminSignup,
  id,
} from '@nivo/types';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AdminRepository } from '@/modules/admin/admin.ports';
import { AdminGuard, type AdminRequest, AdminService } from '@/modules/admin/admin.service';
import { hashPassword } from '@/modules/admin/password';
import { StorageService } from '@/modules/files/storage.service';
import { CatalogRepository } from '@/modules/ports';

const limit = () => Throttle({ default: { ttl: 60000, limit: 10 } });
@Controller('admin/auth')
export class AdminAuthController {
  constructor(@Inject(AdminService) private readonly auth: AdminService) {}
  @Get('session') async session(@Req() req: Request) {
    const [user, state] = await Promise.all([this.auth.current(req), this.auth.admins.registration()]);
    return { user, ...state, demo: this.auth.settings.demo };
  }
  @Post('login') @limit() login(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { identifier, password } = adminCredentials.parse(body);
    return this.auth.login(identifier, password, req, res);
  }
  @Post('logout') logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.auth.logout(req, res);
  }
  @Post('signup') @limit() signup(@Body() body: unknown) {
    const data = adminSignup.parse(body);
    return this.auth.register(data, data.code);
  }
}
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    @Inject(AdminRepository) private readonly admins: AdminRepository,
    @Inject(AdminService) private readonly auth: AdminService,
    @Inject(CatalogRepository) private readonly catalog: CatalogRepository,
    @Inject(StorageService) private readonly files: StorageService,
  ) {}
  @Get('users') list(@Query() query: unknown) {
    const { q, page } = adminQuery.parse(query);
    return this.admins.directory(q, page);
  }
  @Post('users') @limit() async create(@Body() body: unknown) {
    const data = adminCreate.parse(body);
    return this.admins.create(data, await hashPassword(data.password));
  }
  @Patch('users/:id') edit(@Param('id') target: string, @Body() body: unknown) {
    return this.admins.edit(z.uuid().parse(target), adminProfile.parse(body));
  }
  @Patch('users/:id/status') async status(
    @Req() req: AdminRequest,
    @Param('id') target: string,
    @Body() body: unknown,
  ) {
    const { active } = z.strictObject({ active: z.boolean() }).parse(body);
    await this.admins.status(req.admin.id, z.uuid().parse(target), active);
    return { ok: true };
  }
  @Patch('users/:id/password') @limit() async reset(
    @Req() req: AdminRequest,
    @Param('id') target: string,
    @Body() body: unknown,
  ) {
    const userId = z.uuid().parse(target).toLowerCase();
    if (userId === req.admin.id)
      throw new ForbiddenException('Use Change password for your own account.');
    const { password } = adminPassword.parse(body);
    await this.admins.password(userId, await hashPassword(password));
    return { ok: true };
  }
  @Patch('password') @limit() change(
    @Req() req: AdminRequest,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { currentPassword, password } = adminChange.parse(body);
    return this.auth.change(req.admin, currentPassword, password, res);
  }
  @Patch('signup') async toggle(@Body() body: unknown) {
    const { enabled } = z.strictObject({ enabled: z.boolean() }).parse(body);
    await this.admins.toggle(enabled);
    return { ok: true };
  }
  @Post('invitations') @limit() invite() {
    return this.auth.invite();
  }
  @Get('summary') summary() {
    return this.admins.summary();
  }
  @Get('orders') orders(@Query() query: unknown) {
    return this.admins.orders(adminQuery.parse(query).page);
  }
  @Patch('variants/:id') async adjust(@Param('id') slug: string, @Body() body: unknown) {
    await this.catalog.adjust(id.parse(slug), adjustment.parse(body));
    return { ok: true };
  }
  @Get('files/:id') async preview(
    @Req() req: AdminRequest,
    @Param('id') fileId: string,
    @Query('width') width?: string,
  ) {
    const file = await this.files.find(z.uuid().parse(fileId), { adminId: req.admin.id });
    return width === undefined ? this.files.download(file) : this.files.thumbnail(file, width);
  }
  @Post('files') upload(@Req() req: AdminRequest) {
    return this.files.upload({ adminId: req.admin.id }, 'product', req.body);
  }
  @Post('files/uploads') plan(@Req() req: AdminRequest, @Body('size') size: unknown) {
    return this.files.plan({ adminId: req.admin.id }, 'product', size);
  }
  @Post('files/uploads/:id') complete(@Req() req: AdminRequest, @Param('id') fileId: string) {
    return this.files.complete({ adminId: req.admin.id }, z.uuid().parse(fileId));
  }
  @Delete('files/:id') async remove(@Req() req: AdminRequest, @Param('id') fileId: string) {
    await this.files.remove(z.uuid().parse(fileId), { adminId: req.admin.id });
    return { ok: true };
  }
}
