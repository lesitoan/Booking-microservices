import { run, startupFailure } from './platform/bootstrap';
import { GatewayModule } from './app.module';
void run('api-gateway', GatewayModule, 'raw').catch((error) =>
  startupFailure('api-gateway', error),
);
