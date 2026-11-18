import { Catalog } from '../data/catalog';
import { mountCatalog } from '../entrypoints/catalog';
import { startMessaging } from '../../../../packages/technical/messaging';
import { startMetrics } from '../../../../packages/technical/metrics';
import { Reservations } from '../data/reservations';
import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { poolFor } from '../../../../packages/technical/db';

void run('inventory', async server => {
  const pool = poolFor('inventory');
  const reservations = new Reservations(pool);
  const broker = startMessaging('inventory', pool, (db, message) => reservations.handle(db, message));
  reservations.start();
  mountCatalog(server, new Catalog(pool), reservations);
  const stopMetrics = startMetrics('inventory', pool);
  return {
    ready: async () => (await pool.query('SELECT 1')).rowCount === 1 && broker.ready(),
    close: async () => {
      await stopMetrics();
      await Promise.all([reservations.close(), broker.close()]);
      await pool.end();
    },
  };
}).catch(error => startupFailure('inventory', error));
