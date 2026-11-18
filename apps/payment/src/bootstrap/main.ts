import { brokerReady, brokerUrl } from '../../../../packages/technical/broker';
import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { poolFor } from '../../../../packages/technical/db';

void run('payment', async () => {
  const pool = poolFor('payment');
  brokerUrl('payment');
  return {
    ready: async () => (await pool.query('SELECT 1')).rowCount === 1 && await brokerReady('payment'),
    close: () => pool.end(),
  };
}).catch(error => startupFailure('payment', error));
