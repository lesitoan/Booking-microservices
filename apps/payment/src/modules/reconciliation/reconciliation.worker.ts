import { randomUUID } from 'node:crypto';
import type { Database, SqlSession } from '../../platform/database';
import { transaction } from '../../platform/db';
import { ApiError } from '../../platform/http';
import type { Transfer } from '../../domain/payment';
import { readAttempt } from '../attempts/attempts.repository';
import type { ProviderSetup } from '../providers/sepay-provider';
import { receive, transferIdentity } from '../receipts/receipts.repository';
import { ProviderFailure, type SePayApi } from '../providers/sepay-api';

type Job = {
  id: string;
  attempt_id: string | null;
  receipt_id: string | null;
  tries: number;
  scope: string;
  state: string;
};
const local = (date: Date) =>
  new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ');

export async function schedule(
  db: SqlSession,
  options: { attemptId?: string; receiptId?: string; customerId?: string } = {},
) {
  const scope = options.attemptId
    ? 'attempt:' + options.attemptId
    : options.receiptId
      ? 'receipt:' + options.receiptId
      : 'global';
  const attempt = options.attemptId && (await readAttempt(db, 'a.id', options.attemptId));
  if (
    options.attemptId &&
    (!attempt || (options.customerId && attempt.owner_id !== options.customerId))
  ) {
    throw new ApiError(404, 'NOT_FOUND', 'Payment attempt not found.');
  }
  if (
    options.receiptId &&
    !(await db.query('SELECT id FROM receipts WHERE id=$1', [options.receiptId])).rowCount
  ) {
    throw new ApiError(404, 'NOT_FOUND', 'Receipt not found.');
  }
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,78392))', [scope]);
  const jobs = await db.query<Job>(
    "SELECT id,state FROM payment_reconcile_jobs WHERE scope=$1 AND (state IN ('QUEUED','RUNNING') " +
      "OR ($2 AND created_at > clock_timestamp()-interval '30 seconds')) ORDER BY created_at DESC LIMIT 1",
    [scope, Boolean(options.customerId)],
  );
  if (jobs.rows[0]) return { jobId: jobs.rows[0].id, state: jobs.rows[0].state };
  const id = randomUUID();
  await db.query(
    'INSERT INTO payment_reconcile_jobs(id,scope,attempt_id,receipt_id) VALUES ($1,$2,$3,$4)',
    [id, scope, options.attemptId ?? null, options.receiptId ?? null],
  );
  return { jobId: id, state: 'QUEUED' };
}

type TransactionReader = Pick<SePayApi, 'transactions'>;

export class Reconciler {
  private loop?: NodeJS.Timeout;
  private running?: Promise<void>;

  constructor(
    private readonly pool: Database,
    private readonly provider: ProviderSetup,
    private readonly api: TransactionReader,
  ) {}

  start(): void {
    this.loop = setInterval(() => {
      if (this.running) return;
      this.running = this.tick()
        .catch(() => {
          process.stderr.write(
            JSON.stringify({ level: 'warn', service: 'payment', code: 'RECONCILE_RETRY' }) + '\n',
          );
        })
        .finally(() => {
          this.running = undefined;
        });
    }, 1000).unref();
  }

  async close(): Promise<void> {
    clearInterval(this.loop);
    await this.running;
  }

  private async tick(): Promise<void> {
    await transaction(this.pool, async (db) => {
      const { rowCount } = await db.query(
        "SELECT 1 FROM payment_reconcile_jobs WHERE scope='global' AND created_at>clock_timestamp()-interval '60 seconds' LIMIT 1",
      );
      if (!rowCount) await schedule(db);
    });
    const lease = randomUUID();
    const {
      rows: [job],
    } = await this.pool.query<Job>(
      "WITH next AS (SELECT id FROM payment_reconcile_jobs WHERE state IN ('QUEUED','RUNNING') " +
        'AND next_run<=clock_timestamp() AND (lease_until IS NULL OR lease_until<=clock_timestamp()) ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) ' +
        "UPDATE payment_reconcile_jobs j SET state='RUNNING',lease_id=$1,lease_until=clock_timestamp()+interval '15 minutes',tries=tries+1 " +
        'FROM next WHERE j.id=next.id RETURNING j.id,j.attempt_id,j.receipt_id,j.tries,j.scope',
      [lease],
    );
    if (!job) return;
    try {
      await this.process(job, lease);
    } catch (error) {
      const failure = error instanceof ProviderFailure ? error.code : 'RECONCILE_TEMPORARY_FAILURE';
      const terminal = job.tries >= 4 && job.scope !== 'global';
      await this.pool.query(
        "UPDATE payment_reconcile_jobs SET state=$3,last_error=$4,next_run=clock_timestamp()+interval '15 seconds'," +
          'lease_id=NULL,lease_until=NULL,updated_at=clock_timestamp() WHERE id=$1 AND lease_id=$2',
        [job.id, lease, terminal ? 'FAILED' : 'QUEUED', failure],
      );
    }
  }

  private async process(job: Job, lease: string): Promise<void> {
    let cursor: string | undefined;
    const since = new Date();
    let fetched: Transfer[] = [];
    if (job.attempt_id) {
      const value = await readAttempt(this.pool, 'a.id', job.attempt_id);
      if (!value) throw new ProviderFailure('ATTEMPT_NOT_FOUND', true);
      const { rows } = await this.api.transactions({ q: value.code });
      fetched = rows.filter((row) => row.code === value.code);
    } else if (job.receipt_id) {
      const {
        rows: [receipt],
      } = await this.pool.query<{
        reference: string | null;
        bank_transaction_at: Date;
        code: string | null;
      }>('SELECT reference,bank_transaction_at,code FROM receipts WHERE id=$1', [job.receipt_id]);
      const date = receipt.bank_transaction_at.getTime();
      const { rows } = await this.api.transactions({
        ...(receipt.reference ? { reference_number: receipt.reference } : {}),
        transaction_date_from: local(new Date(date - 300000)),
        transaction_date_to: local(new Date(date + 300000)),
      });
      fetched = rows;
    } else {
      const {
        rows: [state],
      } = await this.pool.query<{ provider_cursor: string | null; checked_at: Date }>(
        'SELECT provider_cursor,checked_at FROM payment_reconcile_cursor WHERE singleton',
      );
      const scanFrom = new Date(
        state ? state.checked_at.getTime() - 300000 : since.getTime() - 3600000,
      );
      if (state?.provider_cursor) {
        const page = await this.api.transactions({ since_id: state.provider_cursor });
        cursor = page.cursor ?? state.provider_cursor;
        fetched = page.rows;
      }
      const window = await this.api.transactions({
        transaction_date_from: local(scanFrom),
        transaction_date_to: local(since),
      });
      cursor ??= window.cursor;
      fetched = [...fetched, ...window.rows];
    }

    const unique = new Map(fetched.map((row) => [row.providerId, row]));
    const groupSizes = new Map<string, number>();
    for (const row of unique.values()) {
      const key = transferIdentity(row, this.provider);
      groupSizes.set(key, (groupSizes.get(key) ?? 0) + 1);
    }
    for (const row of unique.values()) {
      await transaction(this.pool, (db) =>
        receive(db, row, this.provider, job.id, {
          forceReview: (groupSizes.get(transferIdentity(row, this.provider)) ?? 0) > 1,
        }),
      );
    }
    await transaction(this.pool, async (db) => {
      const final = await db.query(
        "UPDATE payment_reconcile_jobs SET state='SUCCEEDED',lease_id=NULL,lease_until=NULL,last_error=NULL,updated_at=clock_timestamp() WHERE id=$1 AND lease_id=$2",
        [job.id, lease],
      );
      if (job.scope === 'global' && final.rowCount)
        await db.query(
          'INSERT INTO payment_reconcile_cursor VALUES (true,$1,$2) ON CONFLICT(singleton) DO UPDATE SET provider_cursor=excluded.provider_cursor,checked_at=excluded.checked_at',
          [cursor ?? null, since],
        );
    });
  }
}
