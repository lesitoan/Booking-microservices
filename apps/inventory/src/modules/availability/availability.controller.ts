import { Controller, Get, Query } from '@nestjs/common';
import { ContractPipe, Page } from '../../platform/nest-http';
import { calendarSearch, type CalendarSearch } from './availability.dto';
import { AvailabilityService } from './availability.service';

@Controller('api/v1/availability-calendar')
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}
  @Get()
  async calendar(@Query(new ContractPipe(calendarSearch)) query: CalendarSearch) {
    const result = await this.availability.calendar(query);
    return new Page(result.data, result.meta);
  }
}
