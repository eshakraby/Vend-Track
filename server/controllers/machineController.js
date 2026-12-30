const { db } = require('../database/db');
const { generateNextCode, parsePositiveInt } = require('../utils/codeGenerator');

const VALID_STATUSES = ['Active', 'Inactive', 'Maintenance'];

function getAllMachines(req, res, next) {
  try {
    const { search = '', status = '' } = req.query;
    const conditions = [];
    const params = [];

    if (search.trim()) {
      const term = `%${search.trim()}%`;
      conditions.push('(m.machine_code LIKE ? OR m.name LIKE ? OR m.location LIKE ?)');
      params.push(term, term, term);
    }

    if (status && VALID_STATUSES.includes(status)) {
      conditions.push('m.status = ?');
      params.push(status);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const machines = db.prepare(`
      SELECT
        m.*,
        COALESCE(SUM(i.quantity), 0) AS current_stock,
        COUNT(i.id) AS product_count
      FROM machines m
      LEFT JOIN inventory i ON m.id = i.machine_id
      ${whereClause}
      GROUP BY m.id
      ORDER BY m.id DESC
    `).all(...params);

    res.json({ machines });
  } catch (error) {
    next(error);
  }
}

function getMachineById(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: 'Invalid machine ID.' });
    }

    const machine = db.prepare(`
      SELECT
        m.*,
        COALESCE(SUM(i.quantity), 0) AS current_stock,
        COUNT(i.id) AS product_count
      FROM machines m
      LEFT JOIN inventory i ON m.id = i.machine_id
      WHERE m.id = ?
      GROUP BY m.id
    `).get(id);

    if (!machine) {
      return res.status(404).json({ message: 'Vending machine not found.' });
    }

    const products = db.prepare(`
      SELECT
        i.id AS inventory_id,
        i.quantity,
        i.minimum_stock_level,
        i.slot_code,
        i.updated_at,
        p.id AS product_id,
        p.product_code,
        p.name,
        p.category,
        p.price,
        p.expiry_date,
        p.image_url
      FROM inventory i
      JOIN products p ON i.product_id = p.id
      WHERE i.machine_id = ?
      ORDER BY i.slot_code ASC, p.name ASC
    `).all(id);

    const recentTransactions = db.prepare(`
      SELECT
        t.*,
        p.product_code,
        p.name AS product_name
      FROM transactions t
      JOIN products p ON t.product_id = p.id
      WHERE t.machine_id = ?
      ORDER BY t.created_at DESC, t.id DESC
      LIMIT 10
    `).all(id);

    res.json({ machine, products, recentTransactions });
  } catch (error) {
    next(error);
  }
}

function createMachine(req, res, next) {
  try {
    const {
      machine_code,
      name,
      location,
      status = 'Active',
      installation_date,
      total_capacity,
      notes = '',
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Machine name is required.' });
    }
    if (!location || !location.trim()) {
      return res.status(400).json({ message: 'Machine location is required.' });
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid machine status. Must be Active, Inactive, or Maintenance.' });
    }

    const capacity = parsePositiveInt(total_capacity);
    if (!capacity) {
      return res.status(400).json({ message: 'Total capacity must be a positive integer.' });
    }

    const installDate = installation_date && installation_date.trim()
      ? installation_date.trim()
      : new Date().toISOString().slice(0, 10);

    const code = machine_code && machine_code.trim()
      ? machine_code.trim().toUpperCase()
      : generateNextCode('machines', 'machine_code', 'VM', 101);

    const result = db.prepare(`
      INSERT INTO machines (machine_code, name, location, status, installation_date, total_capacity, last_activity, notes)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'), ?)
    `).run(code, name.trim(), location.trim(), status, installDate, capacity, String(notes || '').trim());

    const created = db.prepare(`
      SELECT m.*, 0 AS current_stock, 0 AS product_count
      FROM machines m
      WHERE m.id = ?
    `).get(Number(result.lastInsertRowid));

    res.status(201).json({
      message: 'Vending machine created successfully.',
      machine: created,
    });
  } catch (error) {
    next(error);
  }
}

function updateMachine(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: 'Invalid machine ID.' });
    }

    const existing = db.prepare('SELECT * FROM machines WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ message: 'Vending machine not found.' });
    }

    const {
      machine_code = existing.machine_code,
      name = existing.name,
      location = existing.location,
      status = existing.status,
      installation_date = existing.installation_date,
      total_capacity = existing.total_capacity,
      notes = existing.notes,
    } = req.body;

    if (!String(name).trim()) {
      return res.status(400).json({ message: 'Machine name cannot be empty.' });
    }
    if (!String(location).trim()) {
      return res.status(400).json({ message: 'Machine location cannot be empty.' });
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Invalid machine status.' });
    }

    const capacity = parsePositiveInt(total_capacity);
    if (!capacity) {
      return res.status(400).json({ message: 'Total capacity must be a positive integer.' });
    }

    const stockRow = db.prepare('SELECT COALESCE(SUM(quantity), 0) AS totalStock FROM inventory WHERE machine_id = ?').get(id);
    if (capacity < stockRow.totalStock) {
      return res.status(400).json({
        message: `Total capacity cannot be less than current stock (${stockRow.totalStock} units).`,
      });
    }

    db.prepare(`
      UPDATE machines
      SET machine_code = ?, name = ?, location = ?, status = ?, installation_date = ?, total_capacity = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      String(machine_code).trim().toUpperCase(),
      String(name).trim(),
      String(location).trim(),
      status,
      String(installation_date).trim(),
      capacity,
      String(notes || '').trim(),
      id
    );

    const updated = db.prepare(`
      SELECT m.*, COALESCE(SUM(i.quantity), 0) AS current_stock, COUNT(i.id) AS product_count
      FROM machines m
      LEFT JOIN inventory i ON m.id = i.machine_id
      WHERE m.id = ?
      GROUP BY m.id
    `).get(id);

    res.json({
      message: 'Vending machine updated successfully.',
      machine: updated,
    });
  } catch (error) {
    next(error);
  }
}

function updateMachineStatus(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: 'Invalid machine ID.' });
    }

    const { status } = req.body;
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ message: 'Status must be Active, Inactive, or Maintenance.' });
    }

    const existing = db.prepare('SELECT * FROM machines WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ message: 'Vending machine not found.' });
    }

    db.prepare(`
      UPDATE machines
      SET status = ?, last_activity = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(status, id);

    const updated = db.prepare('SELECT * FROM machines WHERE id = ?').get(id);
    res.json({
      message: `Machine status updated to ${status}.`,
      machine: updated,
    });
  } catch (error) {
    next(error);
  }
}

function deleteMachine(req, res, next) {
  try {
    const id = parsePositiveInt(req.params.id);
    if (!id) {
      return res.status(400).json({ message: 'Invalid machine ID.' });
    }

    const existing = db.prepare('SELECT * FROM machines WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ message: 'Vending machine not found.' });
    }

    const txnCount = db.prepare('SELECT COUNT(*) AS count FROM transactions WHERE machine_id = ?').get(id);
    if (txnCount.count > 0) {
      return res.status(409).json({
        message: 'Cannot delete this machine because it has existing transaction records. Change its status to Inactive instead.',
      });
    }

    db.prepare('DELETE FROM machines WHERE id = ?').run(id);
    res.json({ message: 'Vending machine deleted successfully.' });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllMachines,
  getMachineById,
  createMachine,
  updateMachine,
  updateMachineStatus,
  deleteMachine,
};
