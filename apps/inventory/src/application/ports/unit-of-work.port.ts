export const INVENTORY_UNIT_OF_WORK = Symbol('INVENTORY_UNIT_OF_WORK');

export interface TransactionContext {
  readonly __txBrand?: unique symbol;
}

export interface InventoryUnitOfWorkPort {
  runInTransaction<T>(work: (tx: TransactionContext) => Promise<T>): Promise<T>;
  now(tx?: TransactionContext): Promise<Date>;
  databaseTime(tx?: TransactionContext): Promise<{ now: Date; today: string }>;
  isExpiryPaused(roomId: string): Promise<boolean>;
}
