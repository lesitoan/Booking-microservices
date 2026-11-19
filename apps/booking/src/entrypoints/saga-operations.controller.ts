import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import type { z } from 'zod';
import { adminRecover, adminSagaSearch } from '../../../../packages/contracts/booking';
import { uuid } from '../../../../packages/contracts/http';
import { sendIdempotent, type MutationContext } from '../../../../packages/technical/idempotency';
import { ContractPipe, Mutation, Page, UserAccess } from '../../../../packages/technical/nest-http';
import { SagaOperationsService } from '../application/saga-operations.service';

@Controller('api/v1/admin/sagas')
@UserAccess('ADMIN')
export class SagaOperationsController {
  constructor(private readonly operations: SagaOperationsService) {}
  @Get()
  async list(@Query(new ContractPipe(adminSagaSearch)) query: z.infer<typeof adminSagaSearch>) {
    const { items, ...meta } = await this.operations.list(query);
    return new Page(items, meta);
  }
  @Get(':id')
  detail(@Param('id', new ContractPipe(uuid)) id: string) {
    return this.operations.detail(id);
  }
  @Post(':id/recover')
  async recover(
    @Param('id', new ContractPipe(uuid)) id: string,
    @Body(new ContractPipe(adminRecover)) input: z.infer<typeof adminRecover>,
    @Mutation() context: MutationContext,
    @Res() response: Response,
  ): Promise<void> {
    sendIdempotent(response, await this.operations.recover(id, input, context));
  }
}
