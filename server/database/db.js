const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const defaultDbPath = path.join(__dirname, 'vendtrack.db');
const resolvedDbPath = process.env.DB_PATH
  ? path.resolve(path.join(__dirname, '..'), process.env.DB_PATH)
  : defaultDbPath;

fs.mkdirSync(path.dirname(resolvedDbPath), { recursive: true });

const db = new DatabaseSync(resolvedDbPath);

// Enable foreign keys and WAL mode for data integrity and concurrency
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

function initializeDatabase() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schemaSql);

  // Safe non-destructive migration for existing databases created before image_url existed
  const productColumns = db.prepare('PRAGMA table_info(products)').all();
  const hasImageUrl = productColumns.some((col) => col.name === 'image_url');
  if (!hasImageUrl) {
    db.exec("ALTER TABLE products ADD COLUMN image_url TEXT NOT NULL DEFAULT '';");
  }

  // Safe non-destructive migration to add currency='BDT' and convert legacy USD transactions once
  const txnColumns = db.prepare('PRAGMA table_info(transactions)').all();
  const hasCurrency = txnColumns.some((col) => col.name === 'currency');
  if (!hasCurrency) {
    runInTransaction(() => {
      db.exec("ALTER TABLE transactions ADD COLUMN currency TEXT NOT NULL DEFAULT 'BDT';");
      db.exec(`
        UPDATE transactions
        SET unit_price = ROUND(unit_price * 120, 2),
            total_amount = ROUND(total_amount * 120, 2),
            currency = 'BDT';
      `);
    });
  }
}

/**
 * Execute a callback inside an atomic SQLite transaction.
 * Automatically commits on success or rolls back on any error.
 */
function runInTransaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch (_) {
      // Ignore rollback errors if transaction was already closed
    }
    throw error;
  }
}

initializeDatabase();

module.exports = {
  db,
  DB_PATH: resolvedDbPath,
  initializeDatabase,
  runInTransaction,
};
