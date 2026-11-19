import { Module, Global } from '@nestjs/common';
import { DATABASE } from '../../platform/database';
import { PaymentDatabase } from './payment-database';
@Global()
@Module({
  providers: [PaymentDatabase, { provide: DATABASE, useExisting: PaymentDatabase }],
  exports: [PaymentDatabase, DATABASE],
})
export class DatabaseModule {}
