import { Body, Controller, Get, Header, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import type { z } from 'zod';
import { uuid } from '../../contracts/http';
import { adminUserSearch, adminUserStateChange, adminUserUpdate, registration } from '../../contracts/identity';
import type { Actor } from '../../platform/auth';
import { ContractPipe, CurrentActor, Page, UserAccess } from '../../platform/nest-http';
import { AdminUsersService } from './admin-users.service';

@Controller('api/v1/admin/users')
@UserAccess('ADMIN')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Query(new ContractPipe(adminUserSearch)) input: z.infer<typeof adminUserSearch>) {
    const { items, ...meta } = await this.users.list(input);
    return new Page(items, meta);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  detail(@Param('id', new ContractPipe(uuid)) id: string) {
    return this.users.detail(id);
  }

  @Post()
  create(@CurrentActor() actor: Actor, @Body(new ContractPipe(registration)) input: z.infer<typeof registration>) {
    return this.users.create(actor.id, input);
  }

  @Patch(':id')
  update(
    @CurrentActor() actor: Actor, @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(adminUserUpdate)) input: z.infer<typeof adminUserUpdate>,
  ) {
    return this.users.update(id, actor.id, input);
  }

  @Post(':id/lock')
  @HttpCode(200)
  lock(
    @CurrentActor() actor: Actor, @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(adminUserStateChange)) input: z.infer<typeof adminUserStateChange>,
  ) {
    return this.users.setLock(id, actor.id, true, input.reason);
  }

  @Post(':id/unlock')
  @HttpCode(200)
  unlock(
    @CurrentActor() actor: Actor, @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(adminUserStateChange)) input: z.infer<typeof adminUserStateChange>,
  ) {
    return this.users.setLock(id, actor.id, false, input.reason);
  }
}
