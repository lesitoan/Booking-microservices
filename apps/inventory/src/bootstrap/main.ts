import { Catalog } from '../data/catalog';
import { mountCatalog } from '../entrypoints/catalog';
import { brokerReady, brokerUrl } from '../../../../packages/technical/broker';
import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { poolFor } from '../../../../packages/technical/db';

void run('inventory', async server => {
  const pool = poolFor('inventory');
  brokerUrl('inventory');
  mountCatalog(server, new Catalog(pool));
  return {
    ready: async () => (await pool.query('SELECT 1')).rowCount === 1 && await brokerReady('inventory'),
    close: () => pool.end(),
  };
}).catch(error => startupFailure('inventory', error));
