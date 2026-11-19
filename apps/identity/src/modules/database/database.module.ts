import { Module, Global } from '@nestjs/common';
import { DATABASE } from '../../platform/database';
import { IdentityDatabase } from './identity-database';
@Global()
@Module({
  providers: [IdentityDatabase, { provide: DATABASE, useExisting: IdentityDatabase }],
  exports: [IdentityDatabase, DATABASE],
})
export class DatabaseModule {}
