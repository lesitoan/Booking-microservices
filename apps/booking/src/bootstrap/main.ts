import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { poolFor } from '../../../../packages/technical/db';
import { startMessaging } from '../../../../packages/technical/messaging';
import { startMetrics } from '../../../../packages/technical/metrics';
import { Bookings } from '../data/bookings';
import { Participants } from '../data/participants';
import { mountBookings } from '../entrypoints/bookings';
import { mountSagaOperations } from '../entrypoints/admin';

void run('booking', async server => {
  const pool = poolFor('booking');
  const bookings = new Bookings(pool, new Participants());
  const broker = startMessaging('booking', pool, (db, message) => bookings.handle(db, message));
  bookings.start();
  mountBookings(server, bookings);
  mountSagaOperations(server, bookings);
  const stopMetrics = startMetrics('booking', pool);
  return {
    ready: async () => (await pool.query('SELECT 1')).rowCount === 1 && broker.ready(),
    close: async () => {
      await stopMetrics();
      await Promise.all([bookings.close(), broker.close()]);
      await pool.end();
    },
  };
}).catch(error => startupFailure('booking', error));
