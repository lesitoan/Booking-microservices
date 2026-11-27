import { Controller, Get, Header, Query } from '@nestjs/common';
import type { z } from 'zod';
import { revenueSearch } from '../../contracts/booking';
import { ContractPipe, UserAccess } from '../../platform/nest-http';
import { RevenueService } from './revenue.service';

@Controller('api/v1/admin/statistics')
@UserAccess('ADMIN')
export class AdminRevenueController {
  constructor(private readonly revenue: RevenueService) {}

  @Get('revenue')
  @Header('Cache-Control', 'no-store')
  read(@Query(new ContractPipe(revenueSearch)) query: z.infer<typeof revenueSearch>) {
    return this.revenue.read(query);
  }
}
