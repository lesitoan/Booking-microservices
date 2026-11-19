import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DATABASE } from '../../platform/database';
import { TypeOrmDatabase, typeOrmOptions } from '../../platform/typeorm-database';
import { inventoryEntities } from './entities';
@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({ ...typeOrmOptions('inventory'), entities: inventoryEntities }),
    }),
  ],
  providers: [TypeOrmDatabase, { provide: DATABASE, useExisting: TypeOrmDatabase }],
  exports: [TypeOrmDatabase, DATABASE],
})
export class DatabaseModule {}
