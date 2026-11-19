export interface QueryResult<Row> {
  rows: Row[];
  rowCount: number | null;
}
export interface SqlSession {
  query<Row = Record<string, any>>(sql: string, parameters?: unknown[]): Promise<QueryResult<Row>>;
}
export interface Database extends SqlSession {
  transaction<T>(work: (session: SqlSession) => Promise<T>): Promise<T>;
}
export const DATABASE = Symbol('DATABASE');
