import { brokerReady, brokerUrl } from '../../../../packages/technical/broker';
import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { poolFor } from '../../../../packages/technical/db';

void run('inventory', async () => {
  const pool = poolFor('inventory');
  brokerUrl('inventory');
  return {
    ready: async () => (await pool.query('SELECT 1')).rowCount === 1 && await brokerReady('inventory'),
    close: () => pool.end(),
  };
}).catch(error => startupFailure('inventory', error));
