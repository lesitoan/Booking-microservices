import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { profile } from '../../../../packages/technical/config';
import { poolFor } from '../../../../packages/technical/db';
import { registration } from '../../../../packages/contracts/identity';
import { Users } from '../data/users';
import { mountAuth } from '../entrypoints/auth';

void run('identity', async server => {
  const pool = poolFor('identity');
  const users = new Users(pool);
  mountAuth(server, users);
  for (const [role, displayName] of [['ADMIN', 'Demo Admin'], ['CUSTOMER', 'Demo Customer']] as const) {
    const email = process.env['DEMO_' + role + '_EMAIL'];
    const password = process.env['DEMO_' + role + '_PASSWORD'];
    if (!password && (role === 'CUSTOMER' || profile() === 'dev')) continue;
    const account = registration.parse({ email, password, displayName });
    await users.seed(account.email, account.password, account.displayName, role);
  }
  return {
    ready: async () => (await pool.query('SELECT 1 FROM users LIMIT 1')).rowCount !== null,
    close: () => pool.end(),
  };
}).catch(error => startupFailure('identity', error));
