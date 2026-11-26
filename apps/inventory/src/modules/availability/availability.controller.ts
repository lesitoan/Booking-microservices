import { Controller, Get, Query } from '@nestjs/common';
import { ContractPipe, Page, UserAccess } from '../../platform/nest-http';
import { adminCalendarSearch, calendarSearch, type CalendarSearch } from './availability.dto';
import { AvailabilityService } from './availability.service';

@Controller('api/v1')
export class AvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}
  @Get('availability-calendar')
  async calendar(@Query(new ContractPipe(calendarSearch)) query: CalendarSearch) {
    const result = await this.availability.calendar(query);
    return new Page(result.data, result.meta);
  }

  @Get('admin/availability-calendar')
  @UserAccess('ADMIN')
  async adminCalendar(@Query(new ContractPipe(adminCalendarSearch)) query: CalendarSearch) {
    const result = await this.availability.adminCalendar(query);
    return new Page(result.data, result.meta);
  }
}
