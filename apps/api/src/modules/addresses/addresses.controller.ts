import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Req } from '@nestjs/common';
import { addressInput, addressUpdate } from '@nivo/types';
import type { Request } from 'express';
import { z } from 'zod';
import { AddressRepository } from '@/modules/addresses/address.port';
import { postalDistricts, validateLocation } from '@/modules/addresses/postal';
import { AuthService } from '@/modules/auth/auth.service';

@Controller('addresses')
export class AddressesController {
  constructor(
    @Inject(AddressRepository) private readonly repo: AddressRepository,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}
  @Get('pin/:pin') lookup(@Param('pin') pin: string) {
    return postalDistricts(pin);
  }
  @Get() async list(@Req() req: Request) {
    return this.repo.list((await this.auth.require(req)).id);
  }
  @Post() async create(@Req() req: Request, @Body() body: unknown) {
    const owner = (await this.auth.require(req)).id;
    return this.repo.change(owner, { kind: 'add', data: validateLocation(addressInput.parse(body)) });
  }
  @Patch(':id') async edit(@Req() req: Request, @Param('id') id: string, @Body() body: unknown) {
    const owner = (await this.auth.require(req)).id;
    const { revision, ...data } = addressUpdate.parse(body);
    return this.repo.change(owner, {
      kind: 'edit',
      id: z.uuid().parse(id),
      revision,
      data: validateLocation(data),
    });
  }
  @Patch(':id/default') async makeDefault(@Req() req: Request, @Param('id') id: string) {
    return this.repo.change((await this.auth.require(req)).id, {
      kind: 'default',
      id: z.uuid().parse(id),
    });
  }
  @Delete(':id') async remove(@Req() req: Request, @Param('id') id: string) {
    return this.repo.change((await this.auth.require(req)).id, {
      kind: 'remove',
      id: z.uuid().parse(id),
    });
  }
}
