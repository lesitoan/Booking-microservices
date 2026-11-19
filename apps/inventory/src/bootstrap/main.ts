import { run, startupFailure } from '../../../../packages/technical/bootstrap';
import { InventoryModule } from '../inventory.module';
void run('inventory', InventoryModule).catch(error => startupFailure('inventory', error));
