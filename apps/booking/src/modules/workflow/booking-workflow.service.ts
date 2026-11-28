import { Injectable } from '@nestjs/common';
import { wrapSqlSession } from '../../adapters/outbound/persistence/session-context';
import { BookingRecoveryService } from '../../application/saga/booking-recovery.service';
import { BookingSagaCoordinator } from '../../application/saga/booking-saga.coordinator';
import type { Message } from '../../contracts/events/messages';
import type { SqlSession } from '../../platform/database';

@Injectable()
export class BookingWorkflowService {
  private timer?: NodeJS.Timeout;
  private task?: Promise<void>;

  constructor(
    private readonly coordinator: BookingSagaCoordinator,
    private readonly recovery: BookingRecoveryService,
  ) {}

  start(): void {
    this.timer = setInterval(() => {
      if (this.task) return;
      this.task = this.recovery
        .sweepExpiredSagas()
        .catch(() => {
          process.stderr.write(
            JSON.stringify({ level: 'warn', service: 'booking', code: 'SAGA_WATCHDOG_RETRY' }) +
              '\n',
          );
        })
        .finally(() => {
          this.task = undefined;
        });
    }, 1000).unref();
  }

  async close(): Promise<void> {
    clearInterval(this.timer);
    await this.task;
  }

  handle(db: SqlSession, message: Message): Promise<string[]> {
    return this.coordinator.handle(wrapSqlSession(db), message);
  }
}
