require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { db, initializeDatabase, runInTransaction } = require('./db');

function formatSqlDate(date) {
  return date.toISOString().slice(0, 19).replace('T', ' ');
}

function daysAgo(days, hoursOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(10 + hoursOffset, (days * 17) % 60, 0, 0);
  return formatSqlDate(d);
}

function ensureEvaluatorAccount() {
  const existingEvaluator = db
    .prepare("SELECT id FROM users WHERE LOWER(email) = 'evaluator@vendtrack.com'")
    .get();

  if (!existingEvaluator) {
    const evaluatorHash = bcrypt.hashSync('Evaluator123!', 10);
    db.prepare(
      `INSERT INTO users (name, email, password_hash, role, created_at, updated_at)
       VALUES (?, ?, ?, 'evaluator', datetime('now'), datetime('now'))`
    ).run('Project Evaluator', 'evaluator@vendtrack.com', evaluatorHash);
    console.log('Project evaluator demo account initialized.');
  }
}

function seedDatabase({ reset = false } = {}) {
  initializeDatabase();

  const existingUsers = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (!reset && existingUsers.count > 0) {
    ensureEvaluatorAccount();
    console.log('Database already contains data. Skipping seed (pass --reset to re-seed).');
    return false;
  }

  const passwordHash = bcrypt.hashSync('Admin123!', 10);

  runInTransaction(() => {
    if (reset) {
      db.exec(`
        DELETE FROM inventory_logs;
        DELETE FROM transactions;
        DELETE FROM inventory;
        DELETE FROM products;
        DELETE FROM machines;
        DELETE FROM users;
        DELETE FROM sqlite_sequence;
      `);
    }

    // 1. Insert Default Admin & Project Evaluator Accounts
    db.prepare(
      `INSERT INTO users (name, email, password_hash, role, created_at, updated_at)
       VALUES (?, ?, ?, 'admin', datetime('now'), datetime('now'))`
    ).run('System Administrator', 'admin@vendtrack.com', passwordHash);

    ensureEvaluatorAccount();

    // 2. Insert 5 Vending Machines
    const machines = [
      {
        machine_code: 'VM-101',
        name: 'Engineering Block Lobby',
        location: 'Engineering Building, Ground Floor',
        status: 'Active',
        installation_date: '2025-01-15',
        total_capacity: 120,
        last_activity: daysAgo(0, 1),
        notes: 'High foot-traffic lobby unit near main lecture hall.',
      },
      {
        machine_code: 'VM-102',
        name: 'Central Library Entrance',
        location: 'Main Library, 1st Floor Foyer',
        status: 'Active',
        installation_date: '2025-02-10',
        total_capacity: 100,
        last_activity: daysAgo(0, 2),
        notes: 'Quiet study zone beverages and energy snacks.',
      },
      {
        machine_code: 'VM-103',
        name: 'Student Union Cafeteria',
        location: 'Student Center, East Wing',
        status: 'Active',
        installation_date: '2025-03-04',
        total_capacity: 150,
        last_activity: daysAgo(0, 0),
        notes: 'Largest unit serving meals, snacks, and cold drinks.',
      },
      {
        machine_code: 'VM-104',
        name: 'Science Labs Corridor',
        location: 'Science Complex, 2nd Floor',
        status: 'Maintenance',
        installation_date: '2025-04-20',
        total_capacity: 80,
        last_activity: daysAgo(2, 3),
        notes: 'Cooling compressor scheduled for routine calibration.',
      },
      {
        machine_code: 'VM-105',
        name: 'Sports Complex Gym',
        location: 'Athletics Center, Main Entrance',
        status: 'Inactive',
        installation_date: '2025-05-12',
        total_capacity: 90,
        last_activity: daysAgo(5, 1),
        notes: 'Temporarily powered down during gymnasium renovation.',
      },
    ];

    const insertMachine = db.prepare(
      `INSERT INTO machines (machine_code, name, location, status, installation_date, total_capacity, last_activity, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const machineIds = {};
    for (const m of machines) {
      const info = insertMachine.run(
        m.machine_code,
        m.name,
        m.location,
        m.status,
        m.installation_date,
        m.total_capacity,
        m.last_activity,
        m.notes
      );
      machineIds[m.machine_code] = Number(info.lastInsertRowid);
    }

    // 3. Insert 15 Products (BDT pricing)
    const products = [
      { code: 'PRD-001', name: 'Classic Cola 330ml', category: 'Beverages', price: 80, min: 8, expiry: '2027-06-30', desc: 'Chilled carbonated cola can.' },
      { code: 'PRD-002', name: 'Sparkling Mineral Water 500ml', category: 'Beverages', price: 60, min: 10, expiry: '2027-12-31', desc: 'Pure spring mineral water.' },
      { code: 'PRD-003', name: 'Iced Latte Cold Brew', category: 'Dairy & Coffee', price: 100, min: 6, expiry: '2027-03-15', desc: 'Ready-to-drink arabica iced latte.' },
      { code: 'PRD-004', name: 'Orange Juice 250ml', category: 'Beverages', price: 30, min: 6, expiry: '2027-02-28', desc: '100% pressed Valencia orange juice.' },
      { code: 'PRD-005', name: 'Green Tea Citrus', category: 'Beverages', price: 50, min: 6, expiry: '2027-05-20', desc: 'Lightly sweetened iced green tea.' },
      { code: 'PRD-006', name: 'Salted Potato Chips', category: 'Snacks', price: 40, min: 8, expiry: '2027-04-10', desc: 'Crispy kettle-cooked sea salt chips.' },
      { code: 'PRD-007', name: 'Cheese Nacho Tortilla', category: 'Snacks', price: 60, min: 7, expiry: '2027-04-25', desc: 'Crunchy corn tortilla chips.' },
      { code: 'PRD-008', name: 'Roasted Almond Pack', category: 'Healthy', price: 100, min: 5, expiry: '2027-08-15', desc: 'Lightly roasted California almonds.' },
      { code: 'PRD-009', name: 'Oat & Honey Granola Bar', category: 'Healthy', price: 80, min: 8, expiry: '2027-07-01', desc: 'Whole grain oat bar with wildflower honey.' },
      { code: 'PRD-010', name: 'Protein Chocolate Bar', category: 'Healthy', price: 120, min: 5, expiry: '2027-09-12', desc: '20g whey protein dark chocolate bar.' },
      { code: 'PRD-011', name: 'Dark Chocolate Wafer', category: 'Confectionery', price: 50, min: 8, expiry: '2027-05-05', desc: 'Crispy hazelnut & dark cocoa wafer.' },
      { code: 'PRD-012', name: 'Mint Chewing Gum', category: 'Confectionery', price: 20, min: 10, expiry: '2028-01-15', desc: 'Sugar-free peppermint gum pack.' },
      { code: 'PRD-013', name: 'Strawberry Yogurt Drink', category: 'Dairy & Coffee', price: 50, min: 6, expiry: '2027-01-25', desc: 'Probiotic strawberry yogurt smoothie.' },
      { code: 'PRD-014', name: 'Butter Pretzel Twists', category: 'Snacks', price: 70, min: 6, expiry: '2027-06-18', desc: 'Baked golden mini pretzels.' },
      { code: 'PRD-015', name: 'Electrolyte Sports Drink', category: 'Beverages', price: 60, min: 7, expiry: '2027-10-01', desc: 'Blueberry hydration sports drink.' },
    ];

    const insertProduct = db.prepare(
      `INSERT INTO products (product_code, name, category, price, minimum_stock_level, expiry_date, description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const productIds = {};
    const productPrices = {};
    for (const p of products) {
      const info = insertProduct.run(p.code, p.name, p.category, p.price, p.min, p.expiry, p.desc);
      productIds[p.code] = Number(info.lastInsertRowid);
      productPrices[p.code] = p.price;
    }

    // 4. Insert Multiple Inventory Records (linking products <-> machines)
    // Intentionally include several low-stock items (quantity <= min) for Low Stock Alerts!
    const stockAllocations = [
      // VM-101 (capacity 120, sum = 92)
      { m: 'VM-101', p: 'PRD-001', qty: 18, min: 8, slot: 'A1' },
      { m: 'VM-101', p: 'PRD-002', qty: 20, min: 10, slot: 'A2' },
      { m: 'VM-101', p: 'PRD-003', qty: 4, min: 6, slot: 'A3' }, // Low stock
      { m: 'VM-101', p: 'PRD-006', qty: 16, min: 8, slot: 'B1' },
      { m: 'VM-101', p: 'PRD-009', qty: 14, min: 8, slot: 'B2' },
      { m: 'VM-101', p: 'PRD-011', qty: 20, min: 8, slot: 'C1' },

      // VM-102 (capacity 100, sum = 69)
      { m: 'VM-102', p: 'PRD-002', qty: 15, min: 10, slot: 'A1' },
      { m: 'VM-102', p: 'PRD-003', qty: 12, min: 6, slot: 'A2' },
      { m: 'VM-102', p: 'PRD-005', qty: 5, min: 6, slot: 'A3' }, // Low stock
      { m: 'VM-102', p: 'PRD-008', qty: 11, min: 5, slot: 'B1' },
      { m: 'VM-102', p: 'PRD-009', qty: 14, min: 8, slot: 'B2' },
      { m: 'VM-102', p: 'PRD-012', qty: 12, min: 10, slot: 'C1' },

      // VM-103 (capacity 150, sum = 113)
      { m: 'VM-103', p: 'PRD-001', qty: 22, min: 8, slot: 'A1' },
      { m: 'VM-103', p: 'PRD-004', qty: 15, min: 6, slot: 'A2' },
      { m: 'VM-103', p: 'PRD-006', qty: 6, min: 8, slot: 'B1' }, // Low stock
      { m: 'VM-103', p: 'PRD-007', qty: 18, min: 7, slot: 'B2' },
      { m: 'VM-103', p: 'PRD-010', qty: 14, min: 5, slot: 'C1' },
      { m: 'VM-103', p: 'PRD-013', qty: 16, min: 6, slot: 'C2' },
      { m: 'VM-103', p: 'PRD-014', qty: 22, min: 6, slot: 'D1' },

      // VM-104 (capacity 80, sum = 38)
      { m: 'VM-104', p: 'PRD-001', qty: 10, min: 8, slot: 'A1' },
      { m: 'VM-104', p: 'PRD-004', qty: 3, min: 6, slot: 'A2' }, // Low stock
      { m: 'VM-104', p: 'PRD-007', qty: 12, min: 7, slot: 'B1' },
      { m: 'VM-104', p: 'PRD-011', qty: 13, min: 8, slot: 'B2' },

      // VM-105 (capacity 90, sum = 39)
      { m: 'VM-105', p: 'PRD-002', qty: 14, min: 10, slot: 'A1' },
      { m: 'VM-105', p: 'PRD-010', qty: 4, min: 5, slot: 'B1' }, // Low stock
      { m: 'VM-105', p: 'PRD-015', qty: 15, min: 7, slot: 'A2' },
      { m: 'VM-105', p: 'PRD-014', qty: 6, min: 6, slot: 'B2' }, // At min level
    ];

    const insertInv = db.prepare(
      `INSERT INTO inventory (machine_id, product_id, quantity, minimum_stock_level, slot_code, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    const insertLog = db.prepare(
      `INSERT INTO inventory_logs (product_id, machine_id, previous_quantity, new_quantity, change_amount, change_type, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const s of stockAllocations) {
      const mId = machineIds[s.m];
      const pId = productIds[s.p];
      const seededAt = daysAgo(14, 0);
      insertInv.run(mId, pId, s.qty, s.min, s.slot, seededAt);
      // Initial stock in log (reflecting initial stock before sample sales)
      insertLog.run(
        pId,
        mId,
        0,
        s.qty + 2,
        s.qty + 2,
        'Stock In',
        `Initial stock allocation for slot ${s.slot}`,
        seededAt
      );
    }

    // 5. Insert 26 Sample Transactions across last 14 days
    const sampleTransactions = [
      { code: 'TXN-2026-0001', m: 'VM-101', p: 'PRD-001', qty: 2, method: 'Cash', status: 'Completed', reason: '', day: 13, hr: 1 },
      { code: 'TXN-2026-0002', m: 'VM-102', p: 'PRD-003', qty: 1, method: 'Mobile Banking', status: 'Completed', reason: '', day: 12, hr: 2 },
      { code: 'TXN-2026-0003', m: 'VM-103', p: 'PRD-006', qty: 3, method: 'Cash', status: 'Completed', reason: '', day: 12, hr: 4 },
      { code: 'TXN-2026-0004', m: 'VM-101', p: 'PRD-009', qty: 2, method: 'Mobile Banking', status: 'Completed', reason: '', day: 11, hr: 1 },
      { code: 'TXN-2026-0005', m: 'VM-103', p: 'PRD-010', qty: 1, method: 'Mobile Banking', status: 'Failed', reason: 'Mobile wallet timeout simulation', day: 10, hr: 3 },
      { code: 'TXN-2026-0006', m: 'VM-102', p: 'PRD-002', qty: 2, method: 'Cash', status: 'Completed', reason: '', day: 10, hr: 5 },
      { code: 'TXN-2026-0007', m: 'VM-101', p: 'PRD-003', qty: 2, method: 'Mobile Banking', status: 'Completed', reason: '', day: 9, hr: 2 },
      { code: 'TXN-2026-0008', m: 'VM-103', p: 'PRD-013', qty: 2, method: 'Cash', status: 'Completed', reason: '', day: 8, hr: 1 },
      { code: 'TXN-2026-0009', m: 'VM-104', p: 'PRD-001', qty: 1, method: 'Cash', status: 'Completed', reason: '', day: 8, hr: 4 },
      { code: 'TXN-2026-0010', m: 'VM-102', p: 'PRD-008', qty: 2, method: 'Mobile Banking', status: 'Completed', reason: '', day: 7, hr: 3 },
      { code: 'TXN-2026-0011', m: 'VM-103', p: 'PRD-007', qty: 3, method: 'Cash', status: 'Completed', reason: '', day: 6, hr: 2 },
      { code: 'TXN-2026-0012', m: 'VM-101', p: 'PRD-011', qty: 2, method: 'Mobile Banking', status: 'Cancelled', reason: 'Customer cancelled before dispense', day: 6, hr: 5 },
      { code: 'TXN-2026-0013', m: 'VM-105', p: 'PRD-015', qty: 2, method: 'Mobile Banking', status: 'Completed', reason: '', day: 5, hr: 1 },
      { code: 'TXN-2026-0014', m: 'VM-101', p: 'PRD-002', qty: 3, method: 'Cash', status: 'Completed', reason: '', day: 5, hr: 3 },
      { code: 'TXN-2026-0015', m: 'VM-102', p: 'PRD-005', qty: 2, method: 'Mobile Banking', status: 'Completed', reason: '', day: 4, hr: 2 },
      { code: 'TXN-2026-0016', m: 'VM-103', p: 'PRD-001', qty: 4, method: 'Cash', status: 'Completed', reason: '', day: 4, hr: 6 },
      { code: 'TXN-2026-0017', m: 'VM-103', p: 'PRD-014', qty: 2, method: 'Mobile Banking', status: 'Completed', reason: '', day: 3, hr: 1 },
      { code: 'TXN-2026-0018', m: 'VM-101', p: 'PRD-006', qty: 2, method: 'Cash', status: 'Completed', reason: '', day: 3, hr: 4 },
      { code: 'TXN-2026-0019', m: 'VM-102', p: 'PRD-012', qty: 3, method: 'Cash', status: 'Completed', reason: '', day: 2, hr: 2 },
      { code: 'TXN-2026-0020', m: 'VM-103', p: 'PRD-004', qty: 2, method: 'Mobile Banking', status: 'Completed', reason: '', day: 2, hr: 5 },
      { code: 'TXN-2026-0021', m: 'VM-101', p: 'PRD-001', qty: 2, method: 'Mobile Banking', status: 'Completed', reason: '', day: 1, hr: 1 },
      { code: 'TXN-2026-0022', m: 'VM-102', p: 'PRD-003', qty: 2, method: 'Cash', status: 'Completed', reason: '', day: 1, hr: 3 },
      { code: 'TXN-2026-0023', m: 'VM-103', p: 'PRD-010', qty: 2, method: 'Mobile Banking', status: 'Completed', reason: '', day: 1, hr: 6 },
      { code: 'TXN-2026-0024', m: 'VM-101', p: 'PRD-009', qty: 1, method: 'Cash', status: 'Failed', reason: 'Coin acceptor jam simulation', day: 0, hr: 1 },
      { code: 'TXN-2026-0025', m: 'VM-103', p: 'PRD-001', qty: 3, method: 'Mobile Banking', status: 'Completed', reason: '', day: 0, hr: 2 },
      { code: 'TXN-2026-0026', m: 'VM-102', p: 'PRD-008', qty: 2, method: 'Mobile Banking', status: 'Completed', reason: '', day: 0, hr: 3 },
    ];

    const insertTxn = db.prepare(
      `INSERT INTO transactions (transaction_code, machine_id, product_id, quantity, unit_price, total_amount, currency, payment_method, status, failure_reason, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'BDT', ?, ?, ?, ?, ?)`
    );

    for (const t of sampleTransactions) {
      const mId = machineIds[t.m];
      const pId = productIds[t.p];
      const unitPrice = productPrices[t.p];
      const totalAmount = Number((unitPrice * t.qty).toFixed(2));
      const createdAt = daysAgo(t.day, t.hr);
      insertTxn.run(
        t.code,
        mId,
        pId,
        t.qty,
        unitPrice,
        totalAmount,
        t.method,
        t.status,
        t.reason,
        `seed-${t.code}`,
        createdAt
      );

      if (t.status === 'Completed') {
        const invRow = db
          .prepare('SELECT quantity FROM inventory WHERE machine_id = ? AND product_id = ?')
          .get(mId, pId);
        const currentQty = invRow ? invRow.quantity : 10;
        insertLog.run(
          pId,
          mId,
          currentQty + t.qty,
          currentQty,
          -t.qty,
          'Sale',
          `Transaction ${t.code} (${t.method})`,
          createdAt
        );
      }
    }

    // Add a manual adjustment history record for realism
    insertLog.run(
      productIds['PRD-003'],
      machineIds['VM-101'],
      6,
      4,
      -2,
      'Adjustment',
      'Removed 2 units near short shelf-life threshold',
      daysAgo(1, 2)
    );
  });

  console.log('Vend-Track database seeded successfully.');
  return true;
}

if (require.main === module) {
  const reset = process.argv.includes('--reset');
  seedDatabase({ reset: true });
}

module.exports = { seedDatabase, ensureEvaluatorAccount };
