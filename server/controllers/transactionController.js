const { db, runInTransaction } = require('../database/db');
const { generateTransactionCode, parsePositiveInt } = require('../utils/codeGenerator');

const VALID_PAYMENT_METHODS = ['Cash', 'Mobile Banking'];
const VALID_STATUSES = ['Completed', 'Failed', 'Cancelled'];

function getTransactions(req, res, next) {
  try {
    const {
      search = '',
      machine_id = '',
      payment_method = '',
      status = '',
      start_date = '',
      end_date = '',
    } = req.query;

    const conditions = [];
    const params = [];

    if (search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push('(t.transaction_code LIKE ? OR m.name LIKE ? OR m.machine_code LIKE ? OR p.name LIKE ? OR p.product_code LIKE ?)');
      params.push(term, term, term, term, term);
    }

    if (machine_id) {
      const mId = parsePositiveInt(machine_id);
      if (mId) {
        conditions.push('t.machine_id = ?');
        params.push(mId);
      }
    }

    if (payment_method && VALID_PAYMENT_METHODS.includes(payment_method)) {
      conditions.push('t.payment_method = ?');
      params.push(payment_method);
    }

    if (status && VALID_STATUSES.includes(status)) {
      conditions.push('t.status = ?');
      params.push(status);
    }

    if (start_date.trim()) {
      conditions.push('substr(t.created_at, 1, 10) >= ?');
      params.push(start_date.trim());
    }

    if (end_date.trim()) {
      conditions.push('substr(t.created_at, 1, 10) <= ?');
      params.push(end_date.trim());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const transactions = db.prepare(`
      SELECT
        t.*,
        m.machine_code,
        m.name AS machine_name,
        m.location AS machine_location,
        p.product_code,
        p.name AS product_name,
        p.category AS product_category
      FROM transactions t
      JOIN machines m ON t.machine_id = m.id
      JOIN products p ON t.product_id = p.id
      ${whereClause}
      ORDER BY t.created_at DESC, t.id DESC
    `).all(...params);

    res.json({ transactions });
  } catch (error) {
    next(error);
  }
}

function getTransactionById(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: 'Invalid transaction ID.' });
    }

    const transaction = db.prepare(`
      SELECT
        t.*,
        m.machine_code,
        m.name AS machine_name,
        p.product_code,
        p.name AS product_name
      FROM transactions t
      JOIN machines m ON t.machine_id = m.id
      JOIN products p ON t.product_id = p.id
      WHERE t.id = ?
    `).get(id);

    if (!transaction) {
      return res.status(404).json({ message: 'Transaction not found.' });
    }

    res.json({ transaction });
  } catch (error) {
    next(error);
  }
}

function createTransaction(req, res, next) {
  try {
    const {
      machine_id,
      product_id,
      quantity,
      payment_method,
      idempotency_key = null,
      simulate_outcome = 'Completed',
      failure_reason = '',
    } = req.body;

    const mId = parsePositiveInt(machine_id);
    const pId = parsePositiveInt(product_id);
    const qty = parsePositiveInt(quantity);

    if (!mId) {
      return res.status(400).json({ message: 'Please select a valid vending machine.' });
    }
    if (!pId) {
      return res.status(400).json({ message: 'Please select a valid product.' });
    }
    if (!qty) {
      return res.status(400).json({ message: 'Quantity must be a positive integer.' });
    }
    if (!VALID_PAYMENT_METHODS.includes(payment_method)) {
      return res.status(400).json({ message: 'Payment method must be Cash or Mobile Banking.' });
    }
    if (!VALID_STATUSES.includes(simulate_outcome)) {
      return res.status(400).json({ message: 'Invalid transaction outcome.' });
    }

    const cleanIdempotencyKey = idempotency_key ? String(idempotency_key).trim() : null;

    const result = runInTransaction(() => {
      // Prevent duplicate submissions caused by repeated clicks / retries
      if (cleanIdempotencyKey) {
        const duplicate = db.prepare(`
          SELECT t.*, m.machine_code, m.name AS machine_name, p.product_code, p.name AS product_name
          FROM transactions t
          JOIN machines m ON t.machine_id = m.id
          JOIN products p ON t.product_id = p.id
          WHERE t.idempotency_key = ?
        `).get(cleanIdempotencyKey);

        if (duplicate) {
          return { duplicate: true, transaction: duplicate };
        }
      }

      // 1. Check machine status
      const machine = db.prepare('SELECT * FROM machines WHERE id = ?').get(mId);
      if (!machine) {
        const err = new Error('Vending machine not found.');
        err.statusCode = 404;
        throw err;
      }
      if (machine.status !== 'Active') {
        const err = new Error(
          `Transaction blocked: Machine ${machine.machine_code} (${machine.name}) is currently ${machine.status}.`
        );
        err.statusCode = 400;
        throw err;
      }

      // 2. Check product availability
      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(pId);
      if (!product) {
        const err = new Error('Product not found.');
        err.statusCode = 404;
        throw err;
      }

      const inv = db
        .prepare('SELECT * FROM inventory WHERE machine_id = ? AND product_id = ?')
        .get(mId, pId);

      if (!inv) {
        const err = new Error(
          `Product "${product.name}" is not stocked in machine ${machine.machine_code}.`
        );
        err.statusCode = 400;
        throw err;
      }

      // 3. Check stock quantity
      if (inv.quantity < qty) {
        const err = new Error(
          `Insufficient stock for "${product.name}" in ${machine.machine_code}. Available: ${inv.quantity}, Requested: ${qty}.`
        );
        err.statusCode = 400;
        throw err;
      }

      // 4. Calculate total amount
      const unitPrice = Number(product.price);
      const totalAmount = Number((unitPrice * qty).toFixed(2));
      const txnCode = generateTransactionCode();

      const resolvedReason =
        simulate_outcome === 'Completed'
          ? ''
          : String(failure_reason || (simulate_outcome === 'Failed' ? 'Simulated payment failure' : 'Simulated user cancellation')).trim();

      // 5. Save transaction
      const info = db.prepare(`
        INSERT INTO transactions (
          transaction_code, machine_id, product_id, quantity, unit_price, total_amount, currency,
          payment_method, status, failure_reason, idempotency_key, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, 'BDT', ?, ?, ?, ?, datetime('now'))
      `).run(
        txnCode,
        mId,
        pId,
        qty,
        unitPrice,
        totalAmount,
        payment_method,
        simulate_outcome,
        resolvedReason,
        cleanIdempotencyKey
      );

      // 6. Reduce inventory and log only if Completed
      if (simulate_outcome === 'Completed') {
        const prevQty = inv.quantity;
        const newQty = prevQty - qty;
        db.prepare(`UPDATE inventory SET quantity = ?, updated_at = datetime('now') WHERE id = ?`).run(newQty, inv.id);

        db.prepare(`
          INSERT INTO inventory_logs (product_id, machine_id, previous_quantity, new_quantity, change_amount, change_type, notes)
          VALUES (?, ?, ?, ?, ?, 'Sale', ?)
        `).run(pId, mId, prevQty, newQty, -qty, `Transaction ${txnCode} (${payment_method})`);

        db.prepare(`UPDATE machines SET last_activity = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(mId);
      }

      const created = db.prepare(`
        SELECT t.*, m.machine_code, m.name AS machine_name, p.product_code, p.name AS product_name
        FROM transactions t
        JOIN machines m ON t.machine_id = m.id
        JOIN products p ON t.product_id = p.id
        WHERE t.id = ?
      `).get(Number(info.lastInsertRowid));

      return { duplicate: false, transaction: created };
    });

    if (result.duplicate) {
      return res.status(200).json({
        duplicate: true,
        message: 'Duplicate submission prevented. Returning existing transaction.',
        transaction: result.transaction,
      });
    }

    res.status(201).json({
      duplicate: false,
      message:
        result.transaction.status === 'Completed'
          ? `Transaction ${result.transaction.transaction_code} completed successfully.`
          : `Transaction ${result.transaction.transaction_code} recorded as ${result.transaction.status}.`,
      transaction: result.transaction,
    });
  } catch (error) {
    next(error);
  }
}

function cancelTransaction(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: 'Invalid transaction ID.' });
    }

    const updated = runInTransaction(() => {
      const txn = db.prepare('SELECT * FROM transactions WHERE id = ?').get(id);
      if (!txn) {
        const err = new Error('Transaction not found.');
        err.statusCode = 404;
        throw err;
      }

      if (txn.status !== 'Completed') {
        const err = new Error(`Only Completed transactions can be cancelled (current status: ${txn.status}).`);
        err.statusCode = 400;
        throw err;
      }

      const inv = db
        .prepare('SELECT * FROM inventory WHERE machine_id = ? AND product_id = ?')
        .get(txn.machine_id, txn.product_id);

      if (inv) {
        const prevQty = inv.quantity;
        const newQty = prevQty + txn.quantity;
        db.prepare(`UPDATE inventory SET quantity = ?, updated_at = datetime('now') WHERE id = ?`).run(newQty, inv.id);
        db.prepare(`
          INSERT INTO inventory_logs (product_id, machine_id, previous_quantity, new_quantity, change_amount, change_type, notes)
          VALUES (?, ?, ?, ?, ?, 'Adjustment', ?)
        `).run(
          txn.product_id,
          txn.machine_id,
          prevQty,
          newQty,
          txn.quantity,
          `Stock restored from cancelled transaction ${txn.transaction_code}`
        );
      }

      db.prepare(`
        UPDATE transactions
        SET status = 'Cancelled', failure_reason = 'Cancelled by administrator (stock restored)'
        WHERE id = ?
      `).run(id);

      return db.prepare(`
        SELECT t.*, m.machine_code, m.name AS machine_name, p.product_code, p.name AS product_name
        FROM transactions t
        JOIN machines m ON t.machine_id = m.id
        JOIN products p ON t.product_id = p.id
        WHERE t.id = ?
      `).get(id);
    });

    res.json({
      message: `Transaction ${updated.transaction_code} cancelled and stock restored.`,
      transaction: updated,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getTransactions,
  getTransactionById,
  createTransaction,
  cancelTransaction,
};
