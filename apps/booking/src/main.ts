import { run, startupFailure } from './platform/bootstrap';
import { BookingModule } from './app.module';
void run('booking', BookingModule).catch((error) => startupFailure('booking', error));
