import { run, startupFailure } from './platform/bootstrap';
import { IdentityModule } from './app.module';
void run('identity', IdentityModule).catch((error) => startupFailure('identity', error));
