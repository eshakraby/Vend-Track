const { db, runInTransaction } = require('../database/db');
const { parsePositiveInt, parseNonNegativeInt } = require('../utils/codeGenerator');

const VALID_CHANGE_TYPES = ['Stock In', 'Stock Out', 'Adjustment'];

function getInventory(req, res, next) {
  try {
    const { search = '', machine_id = '', low_stock = '' } = req.query;
    const conditions = [];
    const params = [];

    if (search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push('(p.name LIKE ? OR p.product_code LIKE ? OR m.name LIKE ? OR m.machine_code LIKE ?)');
      params.push(term, term, term, term);
    }

    if (machine_id) {
      const mId = parsePositiveInt(machine_id);
      if (mId) {
        conditions.push('i.machine_id = ?');
        params.push(mId);
      }
    }

    if (low_stock === 'true') {
      conditions.push('i.quantity <= i.minimum_stock_level');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const items = db.prepare(`
      SELECT
        i.id,
        i.machine_id,
        i.product_id,
        i.quantity,
        i.minimum_stock_level,
        i.slot_code,
        i.updated_at,
        m.machine_code,
        m.name AS machine_name,
        m.location AS machine_location,
        m.status AS machine_status,
        m.total_capacity AS machine_capacity,
        p.product_code,
        p.name AS product_name,
        p.category,
        p.price,
        p.expiry_date,
        p.image_url,
        CASE WHEN i.quantity <= i.minimum_stock_level THEN 1 ELSE 0 END AS is_low_stock
      FROM inventory i
      JOIN machines m ON i.machine_id = m.id
      JOIN products p ON i.product_id = p.id
      ${whereClause}
      ORDER BY is_low_stock DESC, m.machine_code ASC, p.name ASC
    `).all(...params);

    res.json({ inventory: items });
  } catch (error) {
    next(error);
  }
}

function getLowStockAlerts(_req, res, next) {
  try {
    const alerts = db.prepare(`
      SELECT
        i.id,
        i.machine_id,
        i.product_id,
        i.quantity,
        i.minimum_stock_level,
        i.slot_code,
        m.machine_code,
        m.name AS machine_name,
        m.status AS machine_status,
        p.product_code,
        p.name AS product_name,
        p.category,
        p.image_url
      FROM inventory i
      JOIN machines m ON i.machine_id = m.id
      JOIN products p ON i.product_id = p.id
      WHERE i.quantity <= i.minimum_stock_level
      ORDER BY i.quantity ASC, m.machine_code ASC
    `).all();

    res.json({ alerts });
  } catch (error) {
    next(error);
  }
}

function getInventoryLogs(req, res, next) {
  try {
    const { search = '', machine_id = '', product_id = '', change_type = '' } = req.query;
    const conditions = [];
    const params = [];

    if (search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push('(p.name LIKE ? OR p.product_code LIKE ? OR m.name LIKE ? OR m.machine_code LIKE ? OR l.notes LIKE ?)');
      params.push(term, term, term, term, term);
    }

    if (machine_id) {
      const mId = parsePositiveInt(machine_id);
      if (mId) {
        conditions.push('l.machine_id = ?');
        params.push(mId);
      }
    }

    if (product_id) {
      const pId = parsePositiveInt(product_id);
      if (pId) {
        conditions.push('l.product_id = ?');
        params.push(pId);
      }
    }

    if (change_type && ['Stock In', 'Stock Out', 'Adjustment', 'Sale'].includes(change_type)) {
      conditions.push('l.change_type = ?');
      params.push(change_type);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const logs = db.prepare(`
      SELECT
        l.*,
        m.machine_code,
        m.name AS machine_name,
        p.product_code,
        p.name AS product_name
      FROM inventory_logs l
      JOIN machines m ON l.machine_id = m.id
      JOIN products p ON l.product_id = p.id
      ${whereClause}
      ORDER BY l.created_at DESC, l.id DESC
      LIMIT 200
    `).all(...params);

    res.json({ logs });
  } catch (error) {
    next(error);
  }
}

function updateInventoryStock(req, res, next) {
  try {
    const {
      machine_id,
      product_id,
      change_type,
      amount,
      new_quantity,
      minimum_stock_level,
      slot_code,
      notes = '',
    } = req.body;

    const mId = parsePositiveInt(machine_id);
    const pId = parsePositiveInt(product_id);
    if (!mId || !pId) {
      return res.status(400).json({ message: 'Valid machine and product are required.' });
    }

    if (!VALID_CHANGE_TYPES.includes(change_type)) {
      return res.status(400).json({ message: 'Change type must be Stock In, Stock Out, or Adjustment.' });
    }

    const result = runInTransaction(() => {
      const machine = db.prepare('SELECT * FROM machines WHERE id = ?').get(mId);
      if (!machine) {
        const err = new Error('Vending machine not found.');
        err.statusCode = 404;
        throw err;
      }

      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(pId);
      if (!product) {
        const err = new Error('Product not found.');
        err.statusCode = 404;
        throw err;
      }

      let inventoryRow = db
        .prepare('SELECT * FROM inventory WHERE machine_id = ? AND product_id = ?')
        .get(mId, pId);

      const prevQty = inventoryRow ? inventoryRow.quantity : 0;
      let nextQty = prevQty;

      if (change_type === 'Stock In') {
        const qtyToAdd = parsePositiveInt(amount);
        if (!qtyToAdd) {
          const err = new Error('Stock In amount must be a positive integer.');
          err.statusCode = 400;
          throw err;
        }
        nextQty = prevQty + qtyToAdd;
      } else if (change_type === 'Stock Out') {
        const qtyToRemove = parsePositiveInt(amount);
        if (!qtyToRemove) {
          const err = new Error('Stock Out amount must be a positive integer.');
          err.statusCode = 400;
          throw err;
        }
        if (!inventoryRow) {
          const err = new Error('This product is not stocked in the selected machine.');
          err.statusCode = 400;
          throw err;
        }
        nextQty = prevQty - qtyToRemove;
      } else if (change_type === 'Adjustment') {
        const targetQty = parseNonNegativeInt(new_quantity !== undefined ? new_quantity : amount);
        if (targetQty === null) {
          const err = new Error('Adjusted quantity must be a non-negative integer.');
          err.statusCode = 400;
          throw err;
        }
        nextQty = targetQty;
      }

      if (nextQty < 0) {
        const err = new Error(`Stock cannot become negative. Current stock is ${prevQty}.`);
        err.statusCode = 400;
        throw err;
      }

      const changeAmount = nextQty - prevQty;

      // Enforce machine total capacity on stock increases
      if (changeAmount > 0) {
        const totalMachineStock = db
          .prepare('SELECT COALESCE(SUM(quantity), 0) AS total FROM inventory WHERE machine_id = ?')
          .get(mId).total;

        if (totalMachineStock + changeAmount > machine.total_capacity) {
          const remaining = Math.max(0, machine.total_capacity - totalMachineStock);
          const err = new Error(
            `Exceeds machine capacity (${machine.total_capacity}). Available capacity in ${machine.machine_code}: ${remaining} units.`
          );
          err.statusCode = 400;
          throw err;
        }
      }

      const minLevel =
        minimum_stock_level !== undefined && minimum_stock_level !== ''
          ? parseNonNegativeInt(minimum_stock_level)
          : inventoryRow
          ? inventoryRow.minimum_stock_level
          : product.minimum_stock_level;

      if (minLevel === null) {
        const err = new Error('Minimum stock level must be a non-negative integer.');
        err.statusCode = 400;
        throw err;
      }

      const resolvedSlot = slot_code
        ? String(slot_code).trim().toUpperCase()
        : inventoryRow
        ? inventoryRow.slot_code
        : 'A1';

      if (inventoryRow) {
        db.prepare(`
          UPDATE inventory
          SET quantity = ?, minimum_stock_level = ?, slot_code = ?, updated_at = datetime('now')
          WHERE id = ?
        `).run(nextQty, minLevel, resolvedSlot, inventoryRow.id);
      } else {
        db.prepare(`
          INSERT INTO inventory (machine_id, product_id, quantity, minimum_stock_level, slot_code, updated_at)
          VALUES (?, ?, ?, ?, ?, datetime('now'))
        `).run(mId, pId, nextQty, minLevel, resolvedSlot);
      }

      db.prepare(`
        INSERT INTO inventory_logs (product_id, machine_id, previous_quantity, new_quantity, change_amount, change_type, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        pId,
        mId,
        prevQty,
        nextQty,
        changeAmount,
        change_type,
        String(notes || `${change_type} via Inventory Manager`).trim()
      );

      db.prepare(`UPDATE machines SET last_activity = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(mId);

      return db.prepare(`
        SELECT
          i.*,
          m.machine_code,
          m.name AS machine_name,
          p.product_code,
          p.name AS product_name,
          p.image_url
        FROM inventory i
        JOIN machines m ON i.machine_id = m.id
        JOIN products p ON i.product_id = p.id
        WHERE i.machine_id = ? AND i.product_id = ?
      `).get(mId, pId);
    });

    res.json({
      message: `Inventory updated (${change_type}).`,
      item: result,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getInventory,
  getLowStockAlerts,
  getInventoryLogs,
  updateInventoryStock,
};
