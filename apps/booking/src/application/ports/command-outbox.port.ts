import type { MessageType, Payload } from '../../contracts/events/messages';
import type { TransactionContext } from './unit-of-work.port';

export const COMMAND_OUTBOX_PORT = Symbol('COMMAND_OUTBOX_PORT');

export interface CommandOutboxPort {
  enqueue<T extends MessageType>(
    tx: TransactionContext,
    type: T,
    operationKey: string,
    payload: Payload<T>,
    context: { correlationId: string; causationId?: string; deadline?: string },
  ): Promise<string>;
  replayLatestStepCommand(
    tx: TransactionContext,
    sagaId: string,
    kind: string,
    occurredAtIso: string,
    causationId?: string,
  ): Promise<{ messageId: string; sourceMessageId: string } | undefined>;
}
