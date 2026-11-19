import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DATABASE } from '../../platform/database';
import { TypeOrmDatabase, typeOrmOptions } from '../../platform/typeorm-database';
import { bookingEntities } from './entities';
@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => ({ ...typeOrmOptions('booking'), entities: bookingEntities }),
    }),
  ],
  providers: [TypeOrmDatabase, { provide: DATABASE, useExisting: TypeOrmDatabase }],
  exports: [TypeOrmDatabase, DATABASE],
})
export class DatabaseModule {}
