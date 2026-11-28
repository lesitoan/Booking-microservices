import { Injectable } from '@nestjs/common';
import type { InventoryOutboxPort } from '../../../application/ports/inventory-outbox.port';
import type { TransactionContext } from '../../../application/ports/unit-of-work.port';
import type { Message, MessageType, Payload } from '../../../contracts/events/messages';
import { result } from '../../../platform/messaging';
import { unwrapSqlSession } from '../persistence/session-context';

@Injectable()
export class OutboxInventoryAdapter implements InventoryOutboxPort {
  replyResult<T extends MessageType>(
    tx: TransactionContext,
    source: Message,
    type: T,
    payload: Payload<T>,
  ): Promise<string> {
    return result(unwrapSqlSession(tx), source, type, payload);
  }
}
