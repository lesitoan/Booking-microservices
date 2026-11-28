import type { Message, MessageType, Payload } from '../../contracts/events/messages';
import type { TransactionContext } from './unit-of-work.port';

export const INVENTORY_OUTBOX_PORT = Symbol('INVENTORY_OUTBOX_PORT');

export interface InventoryOutboxPort {
  replyResult<T extends MessageType>(
    tx: TransactionContext,
    source: Message,
    type: T,
    payload: Payload<T>,
  ): Promise<string>;
}
