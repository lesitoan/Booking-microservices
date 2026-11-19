import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
  type BeforeApplicationShutdown,
} from '@nestjs/common';
import type { Pool } from 'pg';
import { DATABASE_POOL } from '../../../../packages/technical/database.module';
import { startMessaging } from '../../../../packages/technical/messaging';
import { startMetrics } from '../../../../packages/technical/metrics';
import { Bookings } from '../data/bookings';

@Injectable()
export class BookingRuntime implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private broker?: ReturnType<typeof startMessaging>;
  private stopMetrics?: () => Promise<void>;
  constructor(
    @Inject(DATABASE_POOL) private readonly pool: Pool,
    private readonly bookings: Bookings,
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
