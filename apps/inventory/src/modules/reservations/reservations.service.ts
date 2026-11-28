import { Injectable } from '@nestjs/common';
import { wrapSqlSession } from '../../adapters/outbound/persistence/session-context';
import { ExpireHoldsUseCase } from '../../application/use-cases/expire-holds.use-case';
import { HandleReservationCommandUseCase } from '../../application/use-cases/handle-reservation-command.use-case';
import type { Message } from '../../contracts/events/messages';
import type { SqlSession } from '../../platform/database';

@Injectable()
export class ReservationsService {
  private expiryJob?: Promise<void>;
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly commands: HandleReservationCommandUseCase,
    private readonly expireHolds: ExpireHoldsUseCase,
  ) {}

  start(): void {
    this.timer = setInterval(() => {
      if (this.expiryJob) return;
      this.expiryJob = this.expireHolds
        .execute()
        .catch(() => {
          process.stderr.write(
            JSON.stringify({ level: 'warn', service: 'inventory', code: 'EXPIRY_RETRY' }) + '\n',
          );
        })
        .finally(() => {
          this.expiryJob = undefined;
        });
    }, 1000).unref();
  }

  async close(): Promise<void> {
    clearInterval(this.timer);
    await this.expiryJob;
  }

  handle(db: SqlSession, message: Message): Promise<string[]> {
    return this.commands.handle(wrapSqlSession(db), message);
  }

  read(id: string) {
    return this.commands.readReservationStatus(id);
  }
}
