import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
  type BeforeApplicationShutdown,
} from '@nestjs/common';
import type { Database } from '../../platform/database';
import { DATABASE } from '../../platform/database';
import { startMessaging } from '../../platform/messaging';
import { startMetrics } from '../../platform/metrics';
import { BookingWorkflowService } from '../workflow/booking-workflow.service';


@Injectable()
export class BookingRuntime implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private broker?: ReturnType<typeof startMessaging>;
  private stopMetrics?: () => Promise<void>;
  constructor(
    @Inject(DATABASE) private readonly pool: Database,
    private readonly bookings: BookingWorkflowService,
  ) {}
  onApplicationBootstrap(): void {
    this.broker = startMessaging('booking', this.pool, (db, message) =>
      this.bookings.handle(db, message),
    );
    this.bookings.start();
    this.stopMetrics = startMetrics('booking', this.pool);
  }
  async ready(): Promise<boolean> {
    return (await this.pool.query('SELECT 1')).rowCount === 1 && !!this.broker?.ready();
  }
  async beforeApplicationShutdown(): Promise<void> {
    await this.stopMetrics?.();
    await Promise.all([this.bookings.close(), this.broker?.close()]);
  }
}
