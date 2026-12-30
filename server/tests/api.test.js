const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Isolate test database in OS temp directory
const tempDbFile = path.join(os.tmpdir(), `vendtrack-test-${Date.now()}.db`);
process.env.DB_PATH = tempDbFile;
process.env.JWT_SECRET = 'test_jwt_secret_vendtrack';

const app = require('../server');
const { seedDatabase } = require('../database/seed');

let server;
let baseUrl;
let authToken;

async function api(route, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${baseUrl}${route}`, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test.before(async () => {
  seedDatabase({ reset: true });
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  for (const suffix of ['', '-wal', '-shm']) {
    const f = `${tempDbFile}${suffix}`;
    if (fs.existsSync(f)) {
      try { fs.unlinkSync(f); } catch (_) {}
    }
  }
});

test('1. Authentication: rejects unauthenticated access, invalid login, and succeeds with seeded admin', async () => {
  const unauth = await fetch(`${baseUrl}/api/dashboard`);
  assert.equal(unauth.status, 401);

  const badEmail = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'not-an-email', password: '123' }),
  });
  assert.equal(badEmail.status, 400);

  const wrongPass = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@vendtrack.com', password: 'WrongPassword!' }),
  });
  assert.equal(wrongPass.status, 401);

  const loginRes = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@vendtrack.com', password: 'Admin123!' }),
  });
  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.data.token);
  authToken = loginRes.data.token;

  const meRes = await api('/api/auth/me');
  assert.equal(meRes.status, 200);
  assert.equal(meRes.data.user.email, 'admin@vendtrack.com');
});

test('2. Vending Machines: CRUD, search, filter, status change, and FK delete protection', async () => {
  const listRes = await api('/api/machines?status=Active');
  assert.equal(listRes.status, 200);
  assert.equal(listRes.data.machines.length, 3);

  const createRes = await api('/api/machines', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Test Auditorium Unit',
      location: 'Auditorium Lobby',
      status: 'Active',
      total_capacity: 60,
    }),
  });
  assert.equal(createRes.status, 201);
  const newMachineId = createRes.data.machine.id;

  const editRes = await api(`/api/machines/${newMachineId}`, {
    method: 'PUT',
    body: JSON.stringify({
      name: 'Auditorium Updated Unit',
      location: 'Auditorium West Wing',
      status: 'Maintenance',
      total_capacity: 75,
    }),
  });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.data.machine.status, 'Maintenance');

  const statusRes = await api(`/api/machines/${newMachineId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'Active' }),
  });
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.data.machine.status, 'Active');

  const detailRes = await api(`/api/machines/${newMachineId}`);
  assert.equal(detailRes.status, 200);

  // Deleting unused machine succeeds
  const delRes = await api(`/api/machines/${newMachineId}`, { method: 'DELETE' });
  assert.equal(delRes.status, 200);

  // Deleting seeded machine with transactions returns 409 Conflict
  const seededMachines = await api('/api/machines?search=VM-101');
  const vm101Id = seededMachines.data.machines[0].id;
  const conflictDel = await api(`/api/machines/${vm101Id}`, { method: 'DELETE' });
  assert.equal(conflictDel.status, 409);
});

test('3. Products & Inventory: CRUD, price update, stock in/out/adjustment, negative & capacity guards', async () => {
  const machinesRes = await api('/api/machines?search=VM-101');
  const vm101 = machinesRes.data.machines[0];

  const createProd = await api('/api/products', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Test Berry Spark',
      category: 'Beverages',
      price: 2.5,
      minimum_stock_level: 5,
      machine_id: vm101.id,
      quantity: 10,
      slot_code: 'D4',
    }),
  });
  assert.equal(createProd.status, 201);
  const prodId = createProd.data.product.id;
  assert.equal(createProd.data.product.total_quantity, 10);

  const priceRes = await api(`/api/products/${prodId}/price`, {
    method: 'PATCH',
    body: JSON.stringify({ price: 3.0 }),
  });
  assert.equal(priceRes.status, 200);
  assert.equal(priceRes.data.product.price, 3);

  // Stock In (+5 -> 15)
  const stockIn = await api('/api/inventory/update', {
    method: 'POST',
    body: JSON.stringify({
      machine_id: vm101.id,
      product_id: prodId,
      change_type: 'Stock In',
      amount: 5,
      notes: 'Test restock',
    }),
  });
  assert.equal(stockIn.status, 200);
  assert.equal(stockIn.data.item.quantity, 15);

  // Stock Out exceeding stock (>15) must fail (never negative)
  const overOut = await api('/api/inventory/update', {
    method: 'POST',
    body: JSON.stringify({
      machine_id: vm101.id,
      product_id: prodId,
      change_type: 'Stock Out',
      amount: 50,
    }),
  });
  assert.equal(overOut.status, 400);

  // Stock In exceeding machine total capacity must fail
  const overCap = await api('/api/inventory/update', {
    method: 'POST',
    body: JSON.stringify({
      machine_id: vm101.id,
      product_id: prodId,
      change_type: 'Stock In',
      amount: 500,
    }),
  });
  assert.equal(overCap.status, 400);

  // Stock Adjustment (=12)
  const adjRes = await api('/api/inventory/update', {
    method: 'POST',
    body: JSON.stringify({
      machine_id: vm101.id,
      product_id: prodId,
      change_type: 'Adjustment',
      new_quantity: 12,
      notes: 'Cycle count adjustment',
    }),
  });
  assert.equal(adjRes.status, 200);
  assert.equal(adjRes.data.item.quantity, 12);

  // Verify logs recorded
  const logsRes = await api(`/api/inventory/logs?product_id=${prodId}`);
  assert.equal(logsRes.status, 200);
  assert.ok(logsRes.data.logs.length >= 3);

  // Delete unused test product
  const delProd = await api(`/api/products/${prodId}`, { method: 'DELETE' });
  assert.equal(delProd.status, 200);
});

test('4. Transactions: atomic stock reduction, idempotency, insufficient stock, inactive machine, and cancel restore', async () => {
  const dashBefore = await api('/api/dashboard');
  const revBefore = dashBefore.data.stats.totalSalesRevenue;

  const invRes = await api('/api/inventory');
  // Find an active machine slot with enough stock
  const activeSlot = invRes.data.inventory.find(
    (i) => i.machine_status === 'Active' && i.quantity >= 10
  );
  assert.ok(activeSlot);

  const idemKey = `test-idem-${Date.now()}`;
  const txnRes = await api('/api/transactions', {
    method: 'POST',
    body: JSON.stringify({
      machine_id: activeSlot.machine_id,
      product_id: activeSlot.product_id,
      quantity: 2,
      payment_method: 'Mobile Banking',
      idempotency_key: idemKey,
    }),
  });
  assert.equal(txnRes.status, 201);
  assert.equal(txnRes.data.duplicate, false);
  assert.equal(txnRes.data.transaction.currency, 'BDT');
  assert.equal(txnRes.data.transaction.total_amount, Number((activeSlot.price * 2).toFixed(2)));

  // Duplicate submission with same idempotency_key must NOT create another transaction or deduct stock again
  const dupRes = await api('/api/transactions', {
    method: 'POST',
    body: JSON.stringify({
      machine_id: activeSlot.machine_id,
      product_id: activeSlot.product_id,
      quantity: 2,
      payment_method: 'Mobile Banking',
      idempotency_key: idemKey,
    }),
  });
  assert.equal(dupRes.status, 200);
  assert.equal(dupRes.data.duplicate, true);
  assert.equal(dupRes.data.transaction.id, txnRes.data.transaction.id);

  // Verify stock reduced by exactly 2 and dashboard revenue increased
  const invAfter = await api(`/api/inventory?machine_id=${activeSlot.machine_id}`);
  const updatedSlot = invAfter.data.inventory.find((i) => i.product_id === activeSlot.product_id);
  assert.equal(updatedSlot.quantity, activeSlot.quantity - 2);

  const dashAfter = await api('/api/dashboard');
  assert.equal(
    dashAfter.data.stats.totalSalesRevenue,
    Number((revBefore + activeSlot.price * 2).toFixed(2))
  );

  // Insufficient stock transaction fails
  const insufficientRes = await api('/api/transactions', {
    method: 'POST',
    body: JSON.stringify({
      machine_id: activeSlot.machine_id,
      product_id: activeSlot.product_id,
      quantity: 999,
      payment_method: 'Cash',
    }),
  });
  assert.equal(insufficientRes.status, 400);

  // Inactive machine transaction fails
  const inactiveSlot = invRes.data.inventory.find((i) => i.machine_status !== 'Active' && i.quantity > 0);
  assert.ok(inactiveSlot);
  const inactiveTxn = await api('/api/transactions', {
    method: 'POST',
    body: JSON.stringify({
      machine_id: inactiveSlot.machine_id,
      product_id: inactiveSlot.product_id,
      quantity: 1,
      payment_method: 'Cash',
    }),
  });
  assert.equal(inactiveTxn.status, 400);

  // Cancel transaction restores stock
  const cancelRes = await api(`/api/transactions/${txnRes.data.transaction.id}/cancel`, {
    method: 'PATCH',
  });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.data.transaction.status, 'Cancelled');

  const invRestored = await api(`/api/inventory?machine_id=${activeSlot.machine_id}`);
  const restoredSlot = invRestored.data.inventory.find((i) => i.product_id === activeSlot.product_id);
  assert.equal(restoredSlot.quantity, activeSlot.quantity);
});

test('5. Reports, Monitoring & Settings endpoints', async () => {
  for (const period of ['daily', 'weekly', 'monthly']) {
    const rep = await api(`/api/reports/overview?period=${period}`);
    assert.equal(rep.status, 200);
    assert.ok(Array.isArray(rep.data.salesSeries));
    assert.ok(Array.isArray(rep.data.productSales));
    assert.ok(Array.isArray(rep.data.machinePerformance));
    assert.ok(Array.isArray(rep.data.inventoryReport));
  }

  const mon = await api('/api/monitoring');
  assert.equal(mon.status, 200);
  assert.equal(mon.data.machines.length, 5);

  const settings = await api('/api/settings');
  assert.equal(settings.status, 200);
  assert.ok(settings.data.systemInfo.sqliteVersion);

  const profUpdate = await api('/api/settings/profile', {
    method: 'PUT',
    body: JSON.stringify({ name: 'Lead Admin', email: 'admin@vendtrack.com' }),
  });
  assert.equal(profUpdate.status, 200);
  assert.equal(profUpdate.data.profile.name, 'Lead Admin');

  const passUpdate = await api('/api/settings/password', {
    method: 'PUT',
    body: JSON.stringify({
      currentPassword: 'Admin123!',
      newPassword: 'NewPassword456!',
      confirmPassword: 'NewPassword456!',
    }),
  });
  assert.equal(passUpdate.status, 200);

  const newLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@vendtrack.com', password: 'NewPassword456!' }),
  });
  assert.equal(newLogin.status, 200);

  const logoutRes = await api('/api/auth/logout', { method: 'POST' });
  assert.equal(logoutRes.status, 200);
});

test('6. Project Evaluator Demo Access: read-only access allowed and all write operations blocked (403)', async () => {
  // Verify ensureEvaluatorAccount creates evaluator even if users table already had admin only
  const { db } = require('../database/db');
  db.prepare("DELETE FROM users WHERE LOWER(email) = 'evaluator@vendtrack.com'").run();
  seedDatabase({ reset: false });

  // Log in as evaluator (without admin token)
  authToken = '';
  const evalLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'evaluator@vendtrack.com', password: 'Evaluator123!' }),
  });
  assert.equal(evalLogin.status, 200);
  assert.ok(evalLogin.data.token);
  assert.equal(evalLogin.data.user.role, 'evaluator');
  authToken = evalLogin.data.token;

  // All GET viewing endpoints succeed
  const readEndpoints = [
    '/api/auth/me',
    '/api/dashboard',
    '/api/machines',
    '/api/machines/1',
    '/api/products',
    '/api/inventory',
    '/api/inventory/alerts',
    '/api/inventory/logs',
    '/api/transactions',
    '/api/reports/overview?period=daily',
    '/api/monitoring',
    '/api/settings',
  ];
  for (const endpoint of readEndpoints) {
    const res = await api(endpoint);
    assert.equal(res.status, 200, `Expected 200 for GET ${endpoint}, got ${res.status}`);
  }

  // All write endpoints return 403 Forbidden
  const writeAttempts = [
    ['POST', '/api/machines', { name: 'Blocked', location: 'Loc', total_capacity: 50 }],
    ['PUT', '/api/machines/1', { name: 'Blocked', location: 'Loc', total_capacity: 50 }],
    ['PATCH', '/api/machines/1/status', { status: 'Inactive' }],
    ['DELETE', '/api/machines/1', undefined],
    ['POST', '/api/products', { name: 'Blocked', category: 'Snacks', price: 1.5 }],
    ['PUT', '/api/products/1', { name: 'Blocked', category: 'Snacks', price: 1.5 }],
    ['PATCH', '/api/products/1/price', { price: 9.99 }],
    ['DELETE', '/api/products/1', undefined],
    ['POST', '/api/inventory/update', { machine_id: 1, product_id: 1, change_type: 'Stock In', amount: 1 }],
    ['POST', '/api/transactions', { machine_id: 1, product_id: 1, quantity: 1, payment_method: 'Cash' }],
    ['PATCH', '/api/transactions/1/cancel', undefined],
    ['PUT', '/api/settings/profile', { name: 'Hacked', email: 'evaluator@vendtrack.com' }],
    ['PUT', '/api/settings/password', { currentPassword: 'Evaluator123!', newPassword: 'NewPass123!', confirmPassword: 'NewPass123!' }],
  ];
  for (const [method, endpoint, body] of writeAttempts) {
    const res = await api(endpoint, {
      method,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    assert.equal(res.status, 403, `Expected 403 for ${method} ${endpoint}, got ${res.status}`);
  }

  const evalLogout = await api('/api/auth/logout', { method: 'POST' });
  assert.equal(evalLogout.status, 200);
});

test('7. Product image_url support, validation, query propagation, and safe legacy DB migration', async () => {
  // Log back in as admin (password updated in test 5)
  authToken = '';
  const adminLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@vendtrack.com', password: 'NewPassword456!' }),
  });
  assert.equal(adminLogin.status, 200);
  authToken = adminLogin.data.token;

  // Reject invalid image URLs on create
  for (const badUrl of ['javascript:alert(1)', 'not-a-valid-url', '//evil.example/img.png', 12345, `https://example.com/${'a'.repeat(1000)}.png`]) {
    const badRes = await api('/api/products', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Invalid Image Product',
        category: 'Beverages',
        price: 1.99,
        image_url: badUrl,
      }),
    });
    assert.equal(badRes.status, 400, `Expected 400 for invalid image_url: ${String(badUrl).slice(0, 30)}`);
  }

  // Create product with valid image_url and machine assignment
  const imgUrl = 'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg';
  const machinesRes = await api('/api/machines?search=VM-101');
  const vm101 = machinesRes.data.machines[0];

  const createRes = await api('/api/products', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Image Verified Drink',
      category: 'Beverages',
      price: 2.4,
      minimum_stock_level: 4,
      image_url: imgUrl,
      machine_id: vm101.id,
      quantity: 3,
      slot_code: 'D9',
    }),
  });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.data.product.image_url, imgUrl);
  const prodId = createRes.data.product.id;

  // Verify image_url is returned in product, inventory, low-stock alerts, machine detail, and monitoring
  const singleProd = await api(`/api/products/${prodId}`);
  assert.equal(singleProd.status, 200);
  assert.equal(singleProd.data.product.image_url, imgUrl);

  const invRes = await api(`/api/inventory?machine_id=${vm101.id}`);
  const invItem = invRes.data.inventory.find((i) => i.product_id === prodId);
  assert.equal(invItem.image_url, imgUrl);

  const alertsRes = await api('/api/inventory/alerts');
  const alertItem = alertsRes.data.alerts.find((a) => a.product_id === prodId);
  assert.equal(alertItem.image_url, imgUrl);

  const machDetail = await api(`/api/machines/${vm101.id}`);
  const machProd = machDetail.data.products.find((p) => p.product_id === prodId);
  assert.equal(machProd.image_url, imgUrl);

  const monRes = await api('/api/monitoring');
  const monVm = monRes.data.machines.find((m) => m.id === vm101.id);
  const monItem = monVm.items.find((i) => i.product_id === prodId);
  assert.equal(monItem.image_url, imgUrl);

  // Update product without image_url preserves existing image_url
  const keepRes = await api(`/api/products/${prodId}`, {
    method: 'PUT',
    body: JSON.stringify({ name: 'Image Verified Drink v2' }),
  });
  assert.equal(keepRes.status, 200);
  assert.equal(keepRes.data.product.image_url, imgUrl);

  // Reject invalid image_url on update
  const badUpdate = await api(`/api/products/${prodId}`, {
    method: 'PUT',
    body: JSON.stringify({ image_url: 'data:text/html,<script>alert(1)</script>' }),
  });
  assert.equal(badUpdate.status, 400);

  // Clear image_url on update
  const clearRes = await api(`/api/products/${prodId}`, {
    method: 'PUT',
    body: JSON.stringify({ image_url: '' }),
  });
  assert.equal(clearRes.status, 200);
  assert.equal(clearRes.data.product.image_url, '');

  // Clean up test product
  const delRes = await api(`/api/products/${prodId}`, { method: 'DELETE' });
  assert.equal(delRes.status, 200);

  // Test non-destructive migration on a legacy database missing products.image_url
  const { DatabaseSync } = require('node:sqlite');
  const { execFileSync } = require('node:child_process');
  const legacyDbFile = path.join(os.tmpdir(), `vendtrack-legacy-${Date.now()}.db`);

  try {
    const legacyDb = new DatabaseSync(legacyDbFile);
    legacyDb.exec(`
      CREATE TABLE products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        price REAL NOT NULL,
        minimum_stock_level INTEGER NOT NULL DEFAULT 5,
        expiry_date TEXT,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO products (product_code, name, category, price)
      VALUES ('PRD-LEGACY', 'Legacy Drink', 'Beverages', 1.75);
    `);
    legacyDb.close();

    // Requiring database/db.js executes initializeDatabase() against legacyDbFile
    execFileSync(
      process.execPath,
      ['-e', "require('./database/db');"],
      {
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, DB_PATH: legacyDbFile },
      }
    );

    const migratedDb = new DatabaseSync(legacyDbFile);
    const cols = migratedDb.prepare('PRAGMA table_info(products)').all().map((c) => c.name);
    assert.ok(cols.includes('image_url'), 'Expected image_url column after migration');
    const row = migratedDb.prepare("SELECT * FROM products WHERE product_code = 'PRD-LEGACY'").get();
    assert.equal(row.name, 'Legacy Drink');
    assert.equal(row.image_url, '');
    migratedDb.close();
  } finally {
    for (const suffix of ['', '-wal', '-shm']) {
      const f = `${legacyDbFile}${suffix}`;
      if (fs.existsSync(f)) {
        try { fs.unlinkSync(f); } catch (_) {}
      }
    }
  }
});

test('8. Product image upload endpoint: auth, evaluator 403, multer validation, and Cloudinary integration', async () => {
  // 1. Unauthenticated upload rejected (401)
  const unauthRes = await fetch(`${baseUrl}/api/products/upload-image`, { method: 'POST' });
  assert.equal(unauthRes.status, 401);

  // 2. Evaluator upload blocked (403)
  const evalLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'evaluator@vendtrack.com', password: 'Evaluator123!' }),
  });
  assert.equal(evalLogin.status, 200);
  const evalForm = new FormData();
  evalForm.append('image', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'test.png');
  const evalUpload = await fetch(`${baseUrl}/api/products/upload-image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${evalLogin.data.token}` },
    body: evalForm,
  });
  assert.equal(evalUpload.status, 403);

  // 3. Admin missing file -> 400
  const adminFormEmpty = new FormData();
  const emptyUpload = await fetch(`${baseUrl}/api/products/upload-image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authToken}` },
    body: adminFormEmpty,
  });
  assert.equal(emptyUpload.status, 400);

  // 4. Admin invalid MIME type -> 400
  const badTypeForm = new FormData();
  badTypeForm.append('image', new Blob(['hello'], { type: 'text/plain' }), 'notes.txt');
  const badTypeUpload = await fetch(`${baseUrl}/api/products/upload-image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authToken}` },
    body: badTypeForm,
  });
  assert.equal(badTypeUpload.status, 400);

  // 5. Admin oversized (> 2MB) -> 400
  const bigForm = new FormData();
  bigForm.append('image', new Blob([Buffer.alloc(2 * 1024 * 1024 + 10)], { type: 'image/png' }), 'big.png');
  const bigUpload = await fetch(`${baseUrl}/api/products/upload-image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authToken}` },
    body: bigForm,
  });
  assert.equal(bigUpload.status, 400);

  // 6. Unconfigured Cloudinary env vars -> clean 503
  delete process.env.CLOUDINARY_CLOUD_NAME;
  delete process.env.CLOUDINARY_API_KEY;
  delete process.env.CLOUDINARY_API_SECRET;
  const validForm = new FormData();
  validForm.append('image', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'drink.png');
  const unconfUpload = await fetch(`${baseUrl}/api/products/upload-image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${authToken}` },
    body: validForm,
  });
  assert.equal(unconfUpload.status, 503);

  // 7. Configured Cloudinary -> trims whitespace/quotes, overrides conflicting CLOUDINARY_URL, and returns secure_url
  const { v2: cloudinary } = require('cloudinary');
  const { Writable } = require('node:stream');
  const origUploadStream = cloudinary.uploader.upload_stream;
  let capturedOpts = null;
  process.env.CLOUDINARY_CLOUD_NAME = ' "demo" ';
  process.env.CLOUDINARY_API_KEY = ' key\r\n';
  process.env.CLOUDINARY_API_SECRET = " 'secret' ";
  process.env.CLOUDINARY_URL = 'cloudinary://wrongkey:wrongsecret@wrongcloud';

  cloudinary.uploader.upload_stream = (opts, cb) => {
    capturedOpts = opts;
    const ws = new Writable({
      write(_chunk, _enc, next) { next(); },
    });
    ws.on('finish', () => {
      cb(null, { secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/vend-track/products/drink.png' });
    });
    return ws;
  };

  try {
    const mockForm = new FormData();
    mockForm.append('image', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'drink.png');
    const okUpload = await fetch(`${baseUrl}/api/products/upload-image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
      body: mockForm,
    });
    assert.equal(okUpload.status, 200);
    assert.equal(capturedOpts.cloud_name, 'demo');
    assert.equal(capturedOpts.api_key, 'key');
    assert.equal(capturedOpts.api_secret, 'secret');
    assert.equal(capturedOpts.signature_version, 2);
    const okData = await okUpload.json();
    assert.equal(okData.image_url, 'https://res.cloudinary.com/demo/image/upload/v1/vend-track/products/drink.png');

    // 8. Fallback to CLOUDINARY_URL when explicit vars are unset
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
    process.env.CLOUDINARY_URL = 'cloudinary://urlkey:url%2Bsecret@urlcloud';

    const urlForm = new FormData();
    urlForm.append('image', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'drink.png');
    const urlUpload = await fetch(`${baseUrl}/api/products/upload-image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authToken}` },
      body: urlForm,
    });
    assert.equal(urlUpload.status, 200);
    assert.equal(capturedOpts.cloud_name, 'urlcloud');
    assert.equal(capturedOpts.api_key, 'urlkey');
    assert.equal(capturedOpts.api_secret, 'url+secret');
  } finally {
    cloudinary.uploader.upload_stream = origUploadStream;
    delete process.env.CLOUDINARY_CLOUD_NAME;
    delete process.env.CLOUDINARY_API_KEY;
    delete process.env.CLOUDINARY_API_SECRET;
    delete process.env.CLOUDINARY_URL;
  }
});

test('9. BDT currency migration: converts legacy USD transactions once and remains idempotent across restarts', () => {
  const { DatabaseSync } = require('node:sqlite');
  const { execFileSync } = require('node:child_process');
  const legacyDbFile = path.join(os.tmpdir(), `vendtrack-currency-mig-${Date.now()}.db`);

  try {
    const legacyDb = new DatabaseSync(legacyDbFile);
    legacyDb.exec(`
      CREATE TABLE machines (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        machine_code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        location TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Active',
        installation_date TEXT NOT NULL,
        total_capacity INTEGER NOT NULL
      );
      CREATE TABLE products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        price REAL NOT NULL
      );
      CREATE TABLE transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        transaction_code TEXT NOT NULL UNIQUE,
        machine_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        quantity INTEGER NOT NULL,
        unit_price REAL NOT NULL,
        total_amount REAL NOT NULL,
        payment_method TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Completed',
        failure_reason TEXT NOT NULL DEFAULT '',
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO machines (machine_code, name, location, installation_date, total_capacity)
      VALUES ('VM-101', 'Test Machine', 'Lobby', '2025-01-01', 50);
      INSERT INTO products (product_code, name, category, price)
      VALUES ('PRD-001', 'Cola', 'Beverages', 80);
      INSERT INTO transactions (transaction_code, machine_id, product_id, quantity, unit_price, total_amount, payment_method, status, created_at)
      VALUES ('TXN-OLD-1', 1, 1, 2, 1.5, 3.0, 'Cash', 'Completed', '2026-11-26 05:41:00');
    `);
    legacyDb.close();

    // First startup triggers migration & 120x conversion
    execFileSync(process.execPath, ['-e', "require('./database/db');"], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, DB_PATH: legacyDbFile },
    });

    // Second startup must NOT re-convert
    execFileSync(process.execPath, ['-e', "require('./database/db');"], {
      cwd: path.join(__dirname, '..'),
      env: { ...process.env, DB_PATH: legacyDbFile },
    });

    const migratedDb = new DatabaseSync(legacyDbFile);
    const cols = migratedDb.prepare('PRAGMA table_info(transactions)').all().map((c) => c.name);
    assert.ok(cols.includes('currency'));

    const row = migratedDb.prepare("SELECT * FROM transactions WHERE transaction_code = 'TXN-OLD-1'").get();
    assert.equal(row.currency, 'BDT');
    assert.equal(row.unit_price, 180);
    assert.equal(row.total_amount, 360);
    assert.equal(row.quantity, 2);
    assert.equal(row.created_at, '2026-11-26 05:41:00');
    migratedDb.close();
  } finally {
    for (const suffix of ['', '-wal', '-shm']) {
      const f = `${legacyDbFile}${suffix}`;
      if (fs.existsSync(f)) {
        try { fs.unlinkSync(f); } catch (_) {}
      }
    }
  }
});
