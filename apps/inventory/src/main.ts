import { run, startupFailure } from './platform/bootstrap';
import { InventoryModule } from './app.module';
void run('inventory', InventoryModule).catch((error) => startupFailure('inventory', error));
