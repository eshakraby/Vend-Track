const { db } = require('../database/db');

function getDashboardOverview(_req, res, next) {
  try {
    const machineStats = db.prepare(`
      SELECT
        COUNT(*) AS totalMachines,
        SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) AS activeMachines,
        SUM(CASE WHEN status = 'Inactive' THEN 1 ELSE 0 END) AS inactiveMachines,
        SUM(CASE WHEN status = 'Maintenance' THEN 1 ELSE 0 END) AS maintenanceMachines
      FROM machines
    `).get();

    const productStats = db.prepare(`
      SELECT COUNT(*) AS totalProducts FROM products
    `).get();

    const stockStats = db.prepare(`
      SELECT
        COALESCE(SUM(quantity), 0) AS totalStock,
        SUM(CASE WHEN quantity <= minimum_stock_level THEN 1 ELSE 0 END) AS lowStockProducts
      FROM inventory
    `).get();

    const transactionStats = db.prepare(`
      SELECT
        COUNT(*) AS totalTransactions,
        SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completedTransactions,
        COALESCE(SUM(CASE WHEN status = 'Completed' THEN total_amount ELSE 0 END), 0) AS totalSalesRevenue
      FROM transactions
    `).get();

    // Sales overview over the last 14 days
    const salesOverview = db.prepare(`
      SELECT
        substr(created_at, 1, 10) AS date,
        ROUND(COALESCE(SUM(CASE WHEN status = 'Completed' THEN total_amount ELSE 0 END), 0), 2) AS revenue,
        COUNT(CASE WHEN status = 'Completed' THEN 1 END) AS transactions
      FROM transactions
      WHERE created_at >= datetime('now', '-14 days')
      GROUP BY substr(created_at, 1, 10)
      ORDER BY date ASC
    `).all();

    // Daily sales for the last 7 days
    const dailySales = db.prepare(`
      SELECT
        substr(created_at, 1, 10) AS date,
        ROUND(COALESCE(SUM(CASE WHEN status = 'Completed' THEN total_amount ELSE 0 END), 0), 2) AS revenue,
        COALESCE(SUM(CASE WHEN status = 'Completed' THEN quantity ELSE 0 END), 0) AS unitsSold,
        COUNT(CASE WHEN status = 'Completed' THEN 1 END) AS transactions
      FROM transactions
      WHERE created_at >= datetime('now', '-7 days')
      GROUP BY substr(created_at, 1, 10)
      ORDER BY date ASC
    `).all();

    // Recent transactions
    const recentTransactions = db.prepare(`
      SELECT
        t.id,
        t.transaction_code,
        t.quantity,
        t.unit_price,
        t.total_amount,
        t.payment_method,
        t.status,
        t.created_at,
        m.id AS machine_id,
        m.machine_code,
        m.name AS machine_name,
        p.id AS product_id,
        p.product_code,
        p.name AS product_name
      FROM transactions t
      JOIN machines m ON t.machine_id = m.id
      JOIN products p ON t.product_id = p.id
      ORDER BY t.created_at DESC, t.id DESC
      LIMIT 8
    `).all();

    // Machine status overview
    const machineStatusOverview = db.prepare(`
      SELECT
        m.id,
        m.machine_code,
        m.name,
        m.location,
        m.status,
        m.total_capacity,
        m.last_activity,
        COALESCE(SUM(i.quantity), 0) AS current_stock,
        COUNT(i.id) AS product_count
      FROM machines m
      LEFT JOIN inventory i ON m.id = i.machine_id
      GROUP BY m.id
      ORDER BY m.machine_code ASC
    `).all();

    // Low stock alerts
    const lowStockAlerts = db.prepare(`
      SELECT
        i.id AS inventory_id,
        i.quantity,
        i.minimum_stock_level,
        i.slot_code,
        m.id AS machine_id,
        m.machine_code,
        m.name AS machine_name,
        p.id AS product_id,
        p.product_code,
        p.name AS product_name,
        p.category
      FROM inventory i
      JOIN machines m ON i.machine_id = m.id
      JOIN products p ON i.product_id = p.id
      WHERE i.quantity <= i.minimum_stock_level
      ORDER BY i.quantity ASC, m.machine_code ASC
    `).all();

    res.json({
      stats: {
        totalMachines: machineStats.totalMachines || 0,
        activeMachines: machineStats.activeMachines || 0,
        inactiveMachines: machineStats.inactiveMachines || 0,
        maintenanceMachines: machineStats.maintenanceMachines || 0,
        totalProducts: productStats.totalProducts || 0,
        totalStock: stockStats.totalStock || 0,
        totalTransactions: transactionStats.totalTransactions || 0,
        completedTransactions: transactionStats.completedTransactions || 0,
        totalSalesRevenue: Number((transactionStats.totalSalesRevenue || 0).toFixed(2)),
        lowStockProducts: stockStats.lowStockProducts || 0,
      },
      salesOverview,
      dailySales,
      recentTransactions,
      machineStatusOverview,
      lowStockAlerts,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { getDashboardOverview };
