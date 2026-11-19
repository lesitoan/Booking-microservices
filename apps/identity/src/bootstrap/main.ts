import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { poolFor } from '../../../../packages/technical/db';
import { Users } from '../data/users';
import { mountAuth } from '../entrypoints/auth';

void run('identity', async server => {
  const pool = poolFor('identity');
  const users = new Users(pool);
  mountAuth(server, users);
  return {
    ready: async () => (await pool.query('SELECT 1 FROM users LIMIT 1')).rowCount !== null,
    close: () => pool.end(),
  };
}).catch(error => startupFailure('identity', error));
