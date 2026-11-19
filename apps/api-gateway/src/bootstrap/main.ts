import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { GatewayModule } from '../gateway.module';
void run('api-gateway', GatewayModule, 'raw').catch(error => startupFailure('api-gateway', error));
