import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { PaymentModule } from '../payment.module';
void run('payment', PaymentModule, 'webhook').catch(error => startupFailure('payment', error));
