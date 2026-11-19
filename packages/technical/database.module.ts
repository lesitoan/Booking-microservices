import {
  Inject,
  Injectable,
  Module,
  type DynamicModule,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { Pool } from 'pg';
import { poolFor } from './db';
import type { Service } from './config';

export const DATABASE_POOL = Symbol('DATABASE_POOL');

@Injectable()
class DatabaseShutdown implements OnApplicationShutdown {
  constructor(@Inject(DATABASE_POOL) private readonly pool: Pool) {}
  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

@Module({})
export class DatabaseModule {
  static forService(service: Service): DynamicModule {
    return {
      module: DatabaseModule,
      providers: [{ provide: DATABASE_POOL, useFactory: () => poolFor(service) }, DatabaseShutdown],
      exports: [DATABASE_POOL],
    };
  }
}
