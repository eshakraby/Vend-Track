const bcrypt = require('bcryptjs');
const os = require('os');
const { db, DB_PATH } = require('../database/db');

function getSettings(req, res, next) {
  try {
    const sqliteVersion = db.prepare('SELECT sqlite_version() AS version').get().version;
    const counts = {
      users: db.prepare('SELECT COUNT(*) AS c FROM users').get().c,
      machines: db.prepare('SELECT COUNT(*) AS c FROM machines').get().c,
      products: db.prepare('SELECT COUNT(*) AS c FROM products').get().c,
      inventory: db.prepare('SELECT COUNT(*) AS c FROM inventory').get().c,
      transactions: db.prepare('SELECT COUNT(*) AS c FROM transactions').get().c,
      inventory_logs: db.prepare('SELECT COUNT(*) AS c FROM inventory_logs').get().c,
    };

    res.json({
      profile: req.user,
      systemInfo: {
        appName: 'Vend-Track API',
        appVersion: '1.0.0',
        nodeVersion: process.version,
        sqliteVersion,
        platform: `${os.type()} ${os.release()} (${os.arch()})`,
        uptimeSeconds: Math.floor(process.uptime()),
        databaseFile: DB_PATH,
        recordCounts: counts,
      },
      projectInfo: {
        title: 'Vend-Track: Vending Machine Management & Transaction System',
        type: 'University CSE Final-Year Project',
        stack: 'React.js + Vite, Node.js + Express.js, SQLite, Recharts, Lucide React, JWT & bcrypt',
        modules: [
          'JWT Admin Authentication',
          'Real-time Database Dashboard',
          'Vending Machine CRUD & Status Control',
          'Product & Multi-Machine Stock Management',
          'Atomic Inventory Tracking & Audit Logs',
          'Simulated Transaction Checkout & Idempotency',
          'Simulated Machine Monitoring',
          'Analytics Reports with CSV Export & Print',
        ],
      },
    });
  } catch (error) {
    next(error);
  }
}

function updateProfile(req, res, next) {
  try {
    const { name, email } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Name is required.' });
    }

    const normalizedEmail = String(email || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Please provide a valid email address.' });
    }

    const conflict = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ? AND id != ?')
      .get(normalizedEmail, req.user.id);
    if (conflict) {
      return res.status(409).json({ message: 'Another account is already using that email.' });
    }

    db.prepare(`
      UPDATE users
      SET name = ?, email = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(String(name).trim(), normalizedEmail, req.user.id);

    const updated = db
      .prepare('SELECT id, name, email, role, created_at FROM users WHERE id = ?')
      .get(req.user.id);

    res.json({
      message: 'Admin profile updated successfully.',
      profile: updated,
    });
  } catch (error) {
    next(error);
  }
}

function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current password and new password are required.' });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters long.' });
    }
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({ message: 'New password and confirmation do not match.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const isMatch = bcrypt.compareSync(String(currentPassword), user.password_hash);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect.' });
    }

    const newHash = bcrypt.hashSync(String(newPassword), 10);
    db.prepare(`
      UPDATE users
      SET password_hash = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(newHash, req.user.id);

    res.json({ message: 'Password changed successfully.' });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getSettings,
  updateProfile,
  changePassword,
};
