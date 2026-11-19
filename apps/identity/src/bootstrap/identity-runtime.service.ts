import { Inject, Injectable } from '@nestjs/common';
import type { Database } from '../../../../packages/technical/database';
import { DATABASE } from '../../../../packages/technical/database';

@Injectable()
export class IdentityRuntime {
  constructor(@Inject(DATABASE) private readonly pool: Database) {}
  async ready(): Promise<boolean> {
    return (await this.pool.query('SELECT 1 FROM users LIMIT 1')).rowCount !== null;
  }
}
