const { db } = require('../database/db');

/**
 * Generates the next sequential human-readable code (e.g., VM-106, PRD-016)
 */
function generateNextCode(table, column, prefix, startNumber = 1) {
  const rows = db.prepare(`SELECT ${column} AS code FROM ${table}`).all();
  let maxNum = startNumber - 1;
  const regex = new RegExp(`^${prefix}-(\\d+)$`);
  for (const row of rows) {
    const match = regex.exec(row.code);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const next = maxNum + 1;
  return `${prefix}-${String(next).padStart(3, '0')}`;
}

/**
 * Generates a unique transaction code like TXN-20261209-0027
 */
function generateTransactionCode() {
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const row = db.prepare('SELECT COALESCE(MAX(id), 0) AS maxId FROM transactions').get();
  const nextNum = Number(row.maxId) + 1;
  const randomSuffix = Math.floor(100 + Math.random() * 900);
  return `TXN-${datePart}-${String(nextNum).padStart(4, '0')}-${randomSuffix}`;
}

/**
 * Safely parses a positive integer, returning null if invalid.
 */
function parsePositiveInt(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

/**
 * Safely parses a non-negative integer, returning null if invalid.
 */
function parseNonNegativeInt(value) {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0) return null;
  return num;
}

module.exports = {
  generateNextCode,
  generateTransactionCode,
  parsePositiveInt,
  parseNonNegativeInt,
};
