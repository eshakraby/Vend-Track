const { db } = require('../database/db');

function getMonitoringOverview(_req, res, next) {
  try {
    const machines = db.prepare(`
      SELECT
        m.*,
        COALESCE(SUM(i.quantity), 0) AS current_stock,
        COUNT(i.id) AS total_skus,
        SUM(CASE WHEN i.quantity = 0 THEN 1 ELSE 0 END) AS out_of_stock_skus,
        SUM(CASE WHEN i.quantity > 0 AND i.quantity <= i.minimum_stock_level THEN 1 ELSE 0 END) AS low_stock_skus
      FROM machines m
      LEFT JOIN inventory i ON m.id = i.machine_id
      GROUP BY m.id
      ORDER BY m.machine_code ASC
    `).all();

    const inventoryItems = db.prepare(`
      SELECT
        i.machine_id,
        i.quantity,
        i.minimum_stock_level,
        i.slot_code,
        p.id AS product_id,
        p.product_code,
        p.name AS product_name,
        p.category,
        p.price,
        p.image_url
      FROM inventory i
      JOIN products p ON i.product_id = p.id
      ORDER BY i.slot_code ASC, p.name ASC
    `).all();

    const itemsByMachine = new Map();
    for (const item of inventoryItems) {
      if (!itemsByMachine.has(item.machine_id)) {
        itemsByMachine.set(item.machine_id, []);
      }
      itemsByMachine.get(item.machine_id).push(item);
    }

    const enriched = machines.map((m) => {
      const capacityPercent = m.total_capacity > 0
        ? Math.round((m.current_stock / m.total_capacity) * 100)
        : 0;

      let maintenanceStatus = 'Operational';
      if (m.status === 'Maintenance') {
        maintenanceStatus = 'Under Maintenance';
      } else if (m.status === 'Inactive') {
        maintenanceStatus = 'Offline / Powered Down';
      } else if ((m.out_of_stock_skus || 0) > 0 || (m.low_stock_skus || 0) > 0) {
        maintenanceStatus = 'Needs Refill';
      }

      return {
        ...m,
        out_of_stock_skus: m.out_of_stock_skus || 0,
        low_stock_skus: m.low_stock_skus || 0,
        available_skus: Math.max(0, (m.total_skus || 0) - (m.out_of_stock_skus || 0)),
        capacity_percent: capacityPercent,
        maintenance_status: maintenanceStatus,
        items: itemsByMachine.get(m.id) || [],
      };
    });

    res.json({ machines: enriched });
  } catch (error) {
    next(error);
  }
}

module.exports = { getMonitoringOverview };
