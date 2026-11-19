import { Injectable, type OnModuleInit, type OnApplicationShutdown } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';
import {
  PrismaDatabase,
  prismaPoolOptions,
  prismaTransactionOptions,
} from '../../platform/prisma-database';

@Injectable()
export class IdentityDatabase
  extends PrismaDatabase
  implements OnModuleInit, OnApplicationShutdown
{
  readonly client: PrismaClient;
  constructor() {
    const adapter = new PrismaPg(prismaPoolOptions('identity'), {
      onPoolError: () =>
        process.stderr.write(
          JSON.stringify({ level: 'error', service: 'identity', code: 'DATABASE_IDLE_ERROR' }) +
            '\n',
        ),
    });
    const client = new PrismaClient({ adapter });
    super(client, (work) => client.$transaction(work, prismaTransactionOptions));
    this.client = client;
  }
  async onModuleInit(): Promise<void> {
    await this.client.$connect();
  }
  async onApplicationShutdown(): Promise<void> {
    await this.client.$disconnect();
  }
}
