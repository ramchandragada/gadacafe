import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const migrations = fileURLToPath(new URL('../drizzle/', import.meta.url));
export function migrate(sqlite) {
  sqlite.exec('CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY, sha256 TEXT NOT NULL)');
  for (const name of readdirSync(migrations).filter(n => /^\d{4}_.+\.sql$/.test(n)).sort()) {
    const sql = readFileSync(migrations + name, 'utf8');
    const hash = createHash('sha256').update(sql).digest('hex');
    const applied = sqlite.prepare('SELECT sha256 FROM local_migrations WHERE name=?').get(name);
    if (applied) {
      if (applied.sha256 !== hash) throw new Error('Existing migration has changed: ' + name);
      continue;
    }
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      sqlite.exec(sql);
      sqlite.prepare('INSERT INTO local_migrations VALUES(?,?)').run(name, hash);
      sqlite.exec('COMMIT');
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  }
}
export function openLocalDatabase(filename = ':memory:') {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
  const sqlite = new DatabaseSync(filename, {enableForeignKeyConstraints: true});
  sqlite.exec('PRAGMA busy_timeout=5000');
  migrate(sqlite);
  function prepare(query, values = []) {
    function execute(returnRows) {
      const statement = sqlite.prepare(query);
      let results = [];
      let changes = 0;
      let lastRowId = 0;
      if (returnRows && statement.columns().length) {
        results = statement.all(...values);
        if (/^\s*(?:INSERT|UPDATE|DELETE|REPLACE)/i.test(query)) {
          const meta = sqlite.prepare('SELECT changes() AS changes, last_insert_rowid() AS id').get();
          changes = Number(meta.changes);
          lastRowId = Number(meta.id);
        }
      } else {
        const meta = statement.run(...values);
        changes = Number(meta.changes);
        lastRowId = Number(meta.lastInsertRowid);
      }
      return {success:true, results, meta:{changes, last_row_id:lastRowId}};
    }
    return {
      bind: (...args) => prepare(query, args),
      async first(column) {
        const row = sqlite.prepare(query).get(...values);
        if (row === undefined) return null;
        return column === undefined ? row : row[column] ?? null;
      },
      async all() { return execute(true); },
      async run() { return execute(false); },
      execute
    };
  }
  const DB = {
    prepare,
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = statements.map(statement => statement.execute(true));
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
  return {DB, sqlite};
}
