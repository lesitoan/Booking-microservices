import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type { ConfirmChannel, ConsumeMessage } from 'amqplib';
import type { Database, SqlSession } from './database';
import {
  decode,
  routeFor,
  type Message,
  type MessageType,
  type Payload,
} from '../contracts/events/messages';
import { brokerConnection, brokerUrl } from './broker';
import { transaction } from './db';
import { fingerprint } from './idempotency';
import { checkpoint, failBeforeConsume, paused } from './faults';

type Worker = 'inventory' | 'payment' | 'booking';
type Handler = (db: SqlSession, message: Message) => Promise<string[]>;
type Connection = Awaited<ReturnType<typeof brokerConnection>>;

export async function enqueue<T extends MessageType>(
  db: SqlSession,
  type: T,
  operationKey: string,
  payload: Payload<T>,
  context: { correlationId: string; causationId?: string; deadline?: string },
): Promise<string> {
  const name = type + '.v1';
  const route = routeFor(name);
  const messageId = randomUUID();
  const message = decode({
    messageId,
    type: name,
    schemaVersion: 1,
    producer: route.producer,
    occurredAt: new Date().toISOString(),
    correlationId: context.correlationId,
    causationId: context.causationId,
    deadline: context.deadline,
    operationKey,
    payload,
  });
  await db.query('INSERT INTO outbox(id,envelope) VALUES ($1,$2)', [
    messageId,
    JSON.stringify(message),
  ]);
  return messageId;
}

export function result<T extends MessageType>(
  db: SqlSession,
  source: Message,
  type: T,
  payload: Payload<T>,
) {
  return enqueue(db, type, 'result:' + source.operationKey, payload, {
    correlationId: source.correlationId,
    causationId: source.messageId,
  });
}

class MessageConflict extends Error {}

async function consume(pool: Database, message: Message, handler: Handler): Promise<void> {
  await transaction(pool, async (db) => {
    const operation = [message.producer, message.type, message.operationKey].join(':');
    const delivery = await db.query(
      'INSERT INTO inbox_deliveries(id,operation) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id',
      [message.messageId, operation],
    );
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,2301))', [operation]);
    const hash = fingerprint(message.payload);
    const { rows } = await db.query<{ fingerprint: string; results: string[] }>(
      'SELECT fingerprint,results FROM inbox_operations WHERE operation=$1',
      [operation],
    );
    if (!delivery.rowCount) {
      const received = (
        await db.query<{ operation: string }>(
          'SELECT operation FROM inbox_deliveries WHERE id=$1',
          [message.messageId],
        )
      ).rows[0];
      if (received.operation !== operation || rows[0]?.fingerprint !== hash)
        throw new MessageConflict();
      return;
    }
    if (rows[0]) {
      if (rows[0].fingerprint !== hash) throw new MessageConflict();
      await db.query(
        'UPDATE outbox SET sent_at=NULL WHERE id=ANY($1::uuid[]) AND sent_at IS NOT NULL',
        [rows[0].results],
      );
      return;
    }
    const results = await handler(db, message);
    await db.query(
      'INSERT INTO inbox_operations(operation,fingerprint,results) VALUES ($1,$2,$3)',
      [operation, hash, results],
    );
  });
}

class Publisher {
  private readonly pending = new Map<string, (error: Error) => void>();

  constructor(private readonly channel: ConfirmChannel) {
    channel.on('return', (message) =>
      this.pending.get(message.properties.messageId)?.(Error('No matching queue')),
    );
    channel.on('close', () => {
      for (const reject of this.pending.values()) reject(Error('Channel closed'));
    });
    channel.on('error', () => undefined);
  }

  publish(
    exchange: string,
    key: string,
    body: Buffer,
    headers: Record<string, unknown> = {},
  ): Promise<void> {
    const transportId = randomUUID();
    return new Promise<void>((resolve, reject) => {
      const finish = (error?: Error | null) => {
        clearTimeout(timer);
        this.pending.delete(transportId);
        if (error) reject(error);
        else resolve();
      };
      const timer = setTimeout(() => finish(Error('Publisher confirm timeout')), 2500).unref();
      this.pending.set(transportId, finish);
      try {
        this.channel.publish(
          exchange,
          key,
          body,
          {
            persistent: true,
            mandatory: true,
            contentType: 'application/json',
            messageId: transportId,
            headers,
          },
          finish,
        );
      } catch {
        finish(Error('Publish failed'));
      }
    });
  }
}

async function releaseLease(
  pool: Database,
  id: string,
  leaseId: string,
  sent: boolean,
): Promise<void> {
  await pool.query(
    'UPDATE outbox SET lease_id=NULL,lease_until=NULL,sent_at=CASE WHEN $3 THEN clock_timestamp() ELSE sent_at END WHERE id=$1 AND lease_id=$2',
    [id, leaseId, sent],
  );
}

async function relay(pool: Database, publisher: Publisher, worker: Worker): Promise<void> {
  const leaseId = randomUUID();
  const { rows } = await pool.query<{ id: string; envelope: Message }>(
    'WITH batch AS (SELECT id FROM outbox WHERE sent_at IS NULL AND (lease_until IS NULL OR lease_until <= clock_timestamp())' +
      ' ORDER BY created_at,id LIMIT 12 FOR UPDATE SKIP LOCKED) ' +
      "UPDATE outbox o SET lease_id=$1,lease_until=clock_timestamp()+interval '15 seconds' FROM batch WHERE o.id=batch.id RETURNING o.id,o.envelope",
    [leaseId],
  );
  await Promise.allSettled(
    rows.map(async (row) => {
      const route = routeFor(row.envelope.type);
      if (route.producer !== worker) throw Error('Outbox service mismatch');
      if (
        row.envelope.payload.bookingId &&
        (await paused(pool, 'PAUSE_OUTBOX', row.envelope.type, row.envelope.payload.bookingId))
      ) {
        await releaseLease(pool, row.id, leaseId, false);
        return;
      }
      try {
        await publisher.publish(
          route.exchange,
          route.key,
          Buffer.from(JSON.stringify(row.envelope)),
        );
      } catch {
        await releaseLease(pool, row.id, leaseId, false);
        throw Error('Outbox publish failed');
      }
      await checkpoint(pool, 'AFTER_PUBLISH_CONFIRM', row.envelope);
      await releaseLease(pool, row.id, leaseId, true);
    }),
  ).then((outcomes) => {
    if (outcomes.some((outcome) => outcome.status === 'rejected'))
      throw Error('Outbox batch incomplete');
  });
}

function log(worker: Worker, code: string, messageId?: string): void {
  process.stderr.write(JSON.stringify({ level: 'warn', service: worker, code, messageId }) + '\n');
}

export function startMessaging(worker: Worker, pool: Database, handler: Handler) {
  brokerUrl(worker);
  const queue = worker + (worker === 'booking' ? '.results.v1' : '.commands.v1');
  const controller = new AbortController();
  let healthy = false;
  let active: Connection | undefined;
  let closed = false;
  const relays = new Set<Promise<void>>();
  const inFlight = new Set<Promise<void>>();
  const ready = () => healthy;
  const pause = () => wait(350, undefined, { signal: controller.signal }).catch(() => undefined);

  const run = async () => {
    while (!closed) {
      let connection: Connection | undefined;
      try {
        connection = await brokerConnection(worker);
        active = connection;
        connection.on('error', () => {
          healthy = false;
        });
        connection.on('close', () => {
          healthy = false;
        });
        if (closed) break;
        const read = await connection.createChannel();
        read.on('close', () => {
          healthy = false;
        });
        read.on('error', () => {
          healthy = false;
        });
        const write = await connection.createConfirmChannel();
        const publisher = new Publisher(write);
        write.on('close', () => {
          healthy = false;
        });
        await read.prefetch(16);
        const handle = async (delivery: ConsumeMessage) => {
          let message: Message | undefined;
          let failure: string | undefined;
          try {
            message = decode(JSON.parse(delivery.content.toString('utf8')), worker);
            const route = routeFor(message.type);
            if (
              delivery.fields.exchange !== worker + '.redelivery.v1' &&
              (delivery.fields.exchange !== route.exchange ||
                delivery.fields.routingKey !== route.key)
            ) {
              throw Error('Invalid routing key');
            }
          } catch {
            failure = 'INVALID_SCHEMA';
          }
          if (message && !failure) {
            try {
              await failBeforeConsume(pool, message);
              await consume(pool, message, handler);
              await checkpoint(pool, 'AFTER_CONSUMER_COMMIT', message);
            } catch (error) {
              failure =
                error instanceof MessageConflict ? 'OPERATION_CONFLICT' : 'PROCESSING_ERROR';
            }
          }
          try {
            if (failure) {
              const attempts = Number(delivery.properties.headers?.['x-booking-retries'] ?? 0);
              const delays = [1000, 3000, 10000];
              if (
                failure === 'PROCESSING_ERROR' &&
                Number.isInteger(attempts) &&
                attempts >= 0 &&
                attempts < delays.length
              ) {
                await publisher.publish(
                  worker + '.retry.v1',
                  String(delays[attempts]),
                  delivery.content,
                  {
                    'x-booking-retries': attempts + 1,
                  },
                );
              } else {
                await publisher.publish(worker + '.dead.v1', 'failed', delivery.content, {
                  'x-booking-failure': failure,
                  'x-booking-retries': attempts,
                });
              }
              log(worker, failure, message?.messageId);
            }
            read.ack(delivery);
          } catch {
            healthy = false;
            await read.close().catch(() => undefined);
          }
        };
        await read.consume(queue, (delivery) => {
          if (!delivery) {
            healthy = false;
            return;
          }
          const task = handle(delivery);
          inFlight.add(task);
          void task.finally(() => inFlight.delete(task));
        });
        healthy = true;
        while (healthy && !closed) {
          const task = relay(pool, publisher, worker).catch(() =>
            log(worker, 'OUTBOX_RELAY_RETRY'),
          );
          relays.add(task);
          await task;
          relays.delete(task);
          await pause();
        }
      } catch {
        healthy = false;
        if (!closed) log(worker, 'BROKER_RECONNECT');
      } finally {
        if (connection) await connection.close().catch(() => undefined);
        if (active === connection) active = undefined;
      }
      if (!closed)
        await wait(1000, undefined, { signal: controller.signal }).catch(() => undefined);
    }
  };

  const running = run();
  return {
    ready,
    close: async () => {
      closed = true;
      healthy = false;
      controller.abort();
      await active?.close().catch(() => undefined);
      await running;
      await Promise.allSettled([...inFlight, ...relays]);
    },
  };
}
