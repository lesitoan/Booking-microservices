import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
import { DATABASE_POOL } from '../../../../packages/technical/database.module';

@Injectable()
export class IdentityRuntime {
  constructor(@Inject(DATABASE_POOL) private readonly pool: Pool) {}
  async ready(): Promise<boolean> {
    return (await this.pool.query('SELECT 1 FROM users LIMIT 1')).rowCount !== null;
  }
}
