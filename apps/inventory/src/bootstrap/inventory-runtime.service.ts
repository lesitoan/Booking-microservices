import {
  Inject,
  Injectable,
  type OnApplicationBootstrap,
  type BeforeApplicationShutdown,
} from '@nestjs/common';
import type { Database } from '../../../../packages/technical/database';
import { DATABASE } from '../../../../packages/technical/database';
import { startMessaging } from '../../../../packages/technical/messaging';
import { startMetrics } from '../../../../packages/technical/metrics';
import { Reservations } from '../data/reservations';

@Injectable()
export class InventoryRuntime implements OnApplicationBootstrap, BeforeApplicationShutdown {
  private broker?: ReturnType<typeof startMessaging>;
  private stopMetrics?: () => Promise<void>;
  constructor(
    @Inject(DATABASE) private readonly pool: Database,
    private readonly reservations: Reservations,
  ) {}
  onApplicationBootstrap(): void {
    this.broker = startMessaging('inventory', this.pool, (db, message) =>
      this.reservations.handle(db, message),
    );
    this.reservations.start();
    this.stopMetrics = startMetrics('inventory', this.pool);
  }
  async ready(): Promise<boolean> {
    return (await this.pool.query('SELECT 1')).rowCount === 1 && !!this.broker?.ready();
  }
  async beforeApplicationShutdown(): Promise<void> {
    await this.stopMetrics?.();
    await Promise.all([this.reservations.close(), this.broker?.close()]);
  }
}
