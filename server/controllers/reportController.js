const { db } = require('../database/db');

function getReportsOverview(req, res, next) {
  try {
    const { start_date = '', end_date = '', period = 'daily' } = req.query;

    const conditions = [];
    const params = [];

    if (start_date.trim()) {
      conditions.push('substr(t.created_at, 1, 10) >= ?');
      params.push(start_date.trim());
    }
    if (end_date.trim()) {
      conditions.push('substr(t.created_at, 1, 10) <= ?');
      params.push(end_date.trim());
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const completedWhere = conditions.length > 0
      ? `WHERE ${conditions.join(' AND ')} AND t.status = 'Completed'`
      : `WHERE t.status = 'Completed'`;

    // 1. Summary Cards
    const summaryRow = db.prepare(`
      SELECT
        COUNT(*) AS totalTransactions,
        SUM(CASE WHEN t.status = 'Completed' THEN 1 ELSE 0 END) AS completedTransactions,
        SUM(CASE WHEN t.status = 'Failed' THEN 1 ELSE 0 END) AS failedTransactions,
        SUM(CASE WHEN t.status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelledTransactions,
        COALESCE(SUM(CASE WHEN t.status = 'Completed' THEN t.quantity ELSE 0 END), 0) AS totalUnitsSold,
        ROUND(COALESCE(SUM(CASE WHEN t.status = 'Completed' THEN t.total_amount ELSE 0 END), 0), 2) AS totalRevenue
      FROM transactions t
      ${whereClause}
    `).get(...params);

    const avgOrderValue =
      summaryRow.completedTransactions > 0
        ? Number((summaryRow.totalRevenue / summaryRow.completedTransactions).toFixed(2))
        : 0;

    // 2. Period Sales Series (Daily / Weekly / Monthly)
    let periodExpr = "substr(t.created_at, 1, 10)";
    if (period === 'weekly') {
      periodExpr = "strftime('%Y-W%W', t.created_at)";
    } else if (period === 'monthly') {
      periodExpr = "substr(t.created_at, 1, 7)";
    }

    const salesSeries = db.prepare(`
      SELECT
        ${periodExpr} AS label,
        COUNT(CASE WHEN t.status = 'Completed' THEN 1 END) AS transactions,
        COALESCE(SUM(CASE WHEN t.status = 'Completed' THEN t.quantity ELSE 0 END), 0) AS unitsSold,
        ROUND(COALESCE(SUM(CASE WHEN t.status = 'Completed' THEN t.total_amount ELSE 0 END), 0), 2) AS revenue
      FROM transactions t
      ${whereClause}
      GROUP BY ${periodExpr}
      ORDER BY label ASC
    `).all(...params);

    // 3. Payment Method Breakdown
    const paymentBreakdown = db.prepare(`
      SELECT
        t.payment_method AS method,
        COUNT(*) AS transactions,
        ROUND(COALESCE(SUM(t.total_amount), 0), 2) AS revenue
      FROM transactions t
      ${completedWhere}
      GROUP BY t.payment_method
    `).all(...params);

    // 4. Product Sales Report
    const productSales = db.prepare(`
      SELECT
        p.id,
        p.product_code,
        p.name,
        p.category,
        p.price AS current_price,
        COUNT(CASE WHEN t.status = 'Completed' THEN 1 END) AS transaction_count,
        COALESCE(SUM(CASE WHEN t.status = 'Completed' THEN t.quantity ELSE 0 END), 0) AS units_sold,
        ROUND(COALESCE(SUM(CASE WHEN t.status = 'Completed' THEN t.total_amount ELSE 0 END), 0), 2) AS total_revenue
      FROM products p
      LEFT JOIN transactions t ON p.id = t.product_id
        ${conditions.length > 0 ? 'AND ' + conditions.join(' AND ') : ''}
      GROUP BY p.id
      ORDER BY total_revenue DESC, units_sold DESC
    `).all(...params);

    // 5. Machine Performance Report
    const machinePerformance = db.prepare(`
      SELECT
        m.id,
        m.machine_code,
        m.name,
        m.location,
        m.status,
        m.total_capacity,
        (SELECT COALESCE(SUM(quantity), 0) FROM inventory WHERE machine_id = m.id) AS current_stock,
        COUNT(CASE WHEN t.status = 'Completed' THEN 1 END) AS completed_transactions,
        COALESCE(SUM(CASE WHEN t.status = 'Completed' THEN t.quantity ELSE 0 END), 0) AS units_sold,
        ROUND(COALESCE(SUM(CASE WHEN t.status = 'Completed' THEN t.total_amount ELSE 0 END), 0), 2) AS total_revenue
      FROM machines m
      LEFT JOIN transactions t ON m.id = t.machine_id
        ${conditions.length > 0 ? 'AND ' + conditions.join(' AND ') : ''}
      GROUP BY m.id
      ORDER BY total_revenue DESC
    `).all(...params);

    // 6. Inventory Report
    const inventoryReport = db.prepare(`
      SELECT
        i.id,
        m.machine_code,
        m.name AS machine_name,
        p.product_code,
        p.name AS product_name,
        p.category,
        p.price,
        i.quantity,
        i.minimum_stock_level,
        i.slot_code,
        ROUND(i.quantity * p.price, 2) AS stock_value,
        CASE
          WHEN i.quantity = 0 THEN 'Out of Stock'
          WHEN i.quantity <= i.minimum_stock_level THEN 'Low Stock'
          ELSE 'Healthy'
        END AS stock_status
      FROM inventory i
      JOIN machines m ON i.machine_id = m.id
      JOIN products p ON i.product_id = p.id
      ORDER BY i.quantity ASC, m.machine_code ASC
    `).all();

    const inventorySummary = inventoryReport.reduce(
      (acc, row) => {
        acc.totalUnits += row.quantity;
        acc.totalValue += row.stock_value;
        if (row.stock_status === 'Low Stock') acc.lowStockItems += 1;
        if (row.stock_status === 'Out of Stock') acc.outOfStockItems += 1;
        return acc;
      },
      { totalUnits: 0, totalValue: 0, lowStockItems: 0, outOfStockItems: 0 }
    );
    inventorySummary.totalValue = Number(inventorySummary.totalValue.toFixed(2));

    res.json({
      summary: {
        ...summaryRow,
        avgOrderValue,
      },
      salesSeries,
      paymentBreakdown,
      productSales,
      machinePerformance,
      inventoryReport,
      inventorySummary,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { getReportsOverview };
