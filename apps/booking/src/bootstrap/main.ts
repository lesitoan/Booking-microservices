import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { BookingModule } from '../booking.module';
void run('booking', BookingModule).catch(error => startupFailure('booking', error));
