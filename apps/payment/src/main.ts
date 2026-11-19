import { run, startupFailure } from './platform/bootstrap';
import { PaymentModule } from './app.module';
void run('payment', PaymentModule, 'webhook').catch((error) => startupFailure('payment', error));
