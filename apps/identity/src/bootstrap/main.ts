import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { IdentityModule } from '../identity.module';
void run('identity', IdentityModule).catch(error => startupFailure('identity', error));
