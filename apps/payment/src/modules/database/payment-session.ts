import type { SqlSession } from '../../platform/database';
import { prismaSqlClient } from '../../platform/prisma-database';
import type { Prisma } from '../../generated/prisma/client';

export function paymentSession(session: SqlSession): Prisma.TransactionClient {
  return prismaSqlClient(session) as Prisma.TransactionClient;
}
