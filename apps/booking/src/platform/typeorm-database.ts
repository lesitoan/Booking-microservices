import { DataSource, EntityManager, type QueryResult as OrmResult } from 'typeorm';
import { Injectable } from '@nestjs/common';
import type { Database, QueryResult, SqlSession } from './database';
import { connectionUrl, type Service } from './config';

class TypeOrmSession implements SqlSession {
  constructor(readonly manager: EntityManager) {}
  async query<Row>(sql: string, parameters: unknown[] = []): Promise<QueryResult<Row>> {
    const runner = this.manager.queryRunner ?? this.manager.connection.createQueryRunner();
    try {
      const result: OrmResult<Row> = await runner.query(sql, parameters, true);
      return { rows: result.records, rowCount: result.affected ?? result.records.length };
    } finally {
      if (!this.manager.queryRunner) await runner.release();
    }
  }
}

@Injectable()
export class TypeOrmDatabase extends TypeOrmSession implements Database {
  constructor(private readonly source: DataSource) {
    super(source.manager);
  }
  transaction<T>(work: (session: SqlSession) => Promise<T>): Promise<T> {
    return this.source.transaction((manager) => work(new TypeOrmSession(manager)));
  }
}

export function ormManager(session: SqlSession): EntityManager {
  if (!(session instanceof TypeOrmSession)) throw new Error('A TypeORM session is required');
  return session.manager;
}

export function typeOrmOptions(service: Service) {
  return {
    type: 'postgres' as const,
    url: connectionUrl(service.toUpperCase() + '_DATABASE_URL', ['postgres:', 'postgresql:']),
    synchronize: false,
    migrationsRun: false,
    logging: false as const,
    retryAttempts: 1,
    extra: {
      max: 10,
      connectionTimeoutMillis: 2000,
      statement_timeout: 8000,
      idle_in_transaction_session_timeout: 10000,
    },
  };
}
