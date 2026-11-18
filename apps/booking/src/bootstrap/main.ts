import { brokerReady, brokerUrl } from '../../../../packages/technical/broker';
import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { poolFor } from '../../../../packages/technical/db';

void run('booking', async () => {
  const pool = poolFor('booking');
  brokerUrl('booking');
  return {
    ready: async () => (await pool.query('SELECT 1')).rowCount === 1 && await brokerReady('booking'),
    close: () => pool.end(),
  };
}).catch(error => startupFailure('booking', error));
