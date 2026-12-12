/** The subset of the Workers D1 API used by the restaurant, also implemented by local SQLite tests. */
export type Role = 'owner' | 'manager' | 'kitchen' | 'waiter' | 'rider';
export interface User {
  id: string;
  role: Role;
  name: string;
}
export interface DbResult<T = Record<string, unknown>> {
  success: boolean;
  results: T[];
  meta: {changes: number; last_row_id: number; [key: string]: unknown};
}
export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T = Record<string, unknown>>(columnName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<DbResult<T>>;
  run<T = Record<string, unknown>>(): Promise<DbResult<T>>;
}
export interface Db {
  prepare(sql: string): Statement;
  batch<T = Record<string, unknown>>(statements: Statement[]): Promise<DbResult<T>[]>;
}
export interface Env {
  DB: Db;
  [key: string]: unknown;
}
