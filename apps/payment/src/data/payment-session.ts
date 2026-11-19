import type { SqlSession } from '../../../../packages/technical/database';
import { prismaSqlClient } from '../../../../packages/technical/prisma-database';
import type { Prisma } from '../generated/prisma/client';

export function paymentSession(session: SqlSession): Prisma.TransactionClient {
  return prismaSqlClient(session) as Prisma.TransactionClient;
}
