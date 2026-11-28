export const PAYMENT_UNIT_OF_WORK = Symbol('PAYMENT_UNIT_OF_WORK');

export interface TransactionContext {
  readonly __txBrand?: unique symbol;
}

export type IdempotentMutationScope = {
  actorId: string;
  operation: string;
  resource?: string;
  key: string;
  correlationId: string;
};

export type IdempotentResult = {
  status: number;
  body: { data: unknown; meta: { correlationId: string } };
};

export interface PaymentUnitOfWorkPort {
  runInTransaction<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T>;
  runIdempotent(
    scope: IdempotentMutationScope,
    input: unknown,
    work: (tx: TransactionContext) => Promise<{ status: number; data: unknown }>,
  ): Promise<IdempotentResult>;
  now(tx?: TransactionContext): Promise<Date>;
}
