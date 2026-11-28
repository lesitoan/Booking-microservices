import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { CommandOutboxPort } from '../../../application/ports/command-outbox.port';
import type { TransactionContext } from '../../../application/ports/unit-of-work.port';
import { decode, type MessageType, type Payload } from '../../../contracts/events/messages';
import { enqueue } from '../../../platform/messaging';
import { unwrapSqlSession } from '../persistence/session-context';

@Injectable()
export class OutboxCommandAdapter implements CommandOutboxPort {
  enqueue<T extends MessageType>(
    tx: TransactionContext,
    type: T,
    operationKey: string,
    payload: Payload<T>,
    context: { correlationId: string; causationId?: string; deadline?: string },
  ): Promise<string> {
    return enqueue(unwrapSqlSession(tx), type, operationKey, payload, context);
  }

  async replayLatestStepCommand(
    tx: TransactionContext,
    sagaId: string,
    kind: string,
    occurredAtIso: string,
    causationId?: string,
  ): Promise<{ messageId: string; sourceMessageId: string } | undefined> {
    const db = unwrapSqlSession(tx);
    const {
      rows: [stored],
    } = await db.query<{ envelope: unknown }>(
      'SELECT o.envelope FROM saga_steps s JOIN outbox o ON o.id=s.message_id WHERE s.saga_id=$1 AND s.kind=$2 ORDER BY s.id DESC LIMIT 1',
      [sagaId, kind],
    );
    if (!stored) return undefined;
    const source = decode(stored.envelope);
    const messageId = randomUUID();
    await db.query('INSERT INTO outbox(id,envelope) VALUES ($1,$2)', [
      messageId,
      JSON.stringify({
        ...source,
        messageId,
        occurredAt: occurredAtIso,
        causationId: causationId ?? source.messageId,
      }),
    ]);
    return { messageId, sourceMessageId: source.messageId };
  }
}
