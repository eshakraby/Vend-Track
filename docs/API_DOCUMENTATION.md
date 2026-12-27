# Vend-Track — REST API Documentation

**Base URL:** `http://localhost:5000/api`  
**Authentication:** All endpoints except `/api/health` and `/api/auth/login` require an `Authorization: Bearer <token>` header.

---

## 1. Health Check
- `GET /api/health` — Returns `{ status: "ok", service: "vend-track-api", timestamp }`

## 2. Authentication
- `POST /api/auth/login` — Body: `{ email, password }`. Returns `{ token, user }`.
- `GET /api/auth/me` — Protected. Returns `{ user }`.
- `POST /api/auth/logout` — Protected. Returns `{ message }`.

## 3. Dashboard
- `GET /api/dashboard` — Returns KPI `stats`, `salesOverview` (14d), `dailySales` (7d), `recentTransactions`, `machineStatusOverview`, and `lowStockAlerts`.

## 4. Vending Machines
- `GET /api/machines?search=&status=` — List machines with computed `current_stock` and `product_count`.
- `GET /api/machines/:id` — Machine details, stocked products, and recent transactions.
- `POST /api/machines` — Create machine (`name`, `location`, `status`, `installation_date`, `total_capacity`, optional `machine_code`, `notes`).
- `PUT /api/machines/:id` — Update machine fields.
- `PATCH /api/machines/:id/status` — Update machine status (`Active` | `Inactive` | `Maintenance`).
- `DELETE /api/machines/:id` — Delete machine (returns `409 Conflict` if machine has transactions).

## 5. Products
- `GET /api/products?search=&category=&machine_id=&low_stock=` — List products with `total_quantity`, `assigned_machines`, and `is_low_stock`.
- `GET /api/products/:id` — Single product with machine assignments.
- `POST /api/products` — Create product (optionally assigns initial stock to `machine_id`).
- `PUT /api/products/:id` — Update product details.
- `PATCH /api/products/:id/price` — Quick price update (`{ price }`).
- `DELETE /api/products/:id` — Delete product (returns `409 Conflict` if linked to transactions).

## 6. Inventory
- `GET /api/inventory?search=&machine_id=&low_stock=` — List machine-product stock slots.
- `GET /api/inventory/alerts` — List slots where `quantity <= minimum_stock_level`.
- `GET /api/inventory/logs?search=&machine_id=&product_id=&change_type=` — List stock movement audit logs.
- `POST /api/inventory/update` — Perform `Stock In`, `Stock Out`, or `Adjustment` inside a DB transaction. Enforces non-negative stock and machine capacity.

## 7. Transactions
- `GET /api/transactions?search=&machine_id=&payment_method=&status=&start_date=&end_date=` — List/filter transactions.
- `GET /api/transactions/:id` — Single transaction details.
- `POST /api/transactions` — Simulate purchase (`machine_id`, `product_id`, `quantity`, `payment_method`, optional `idempotency_key`, `simulate_outcome`). Checks active machine, stocked product, and sufficient stock; atomically deducts inventory and logs sale.
- `PATCH /api/transactions/:id/cancel` — Cancels a `Completed` transaction and restores inventory stock.

## 8. Monitoring
- `GET /api/monitoring` — Returns machine telemetry: stock levels, capacity %, available/low/out-of-stock SKUs, last activity, and maintenance status.

## 9. Reports
- `GET /api/reports/overview?period=daily|weekly|monthly&start_date=&end_date=` — Returns `summary`, `salesSeries`, `paymentBreakdown`, `productSales`, `machinePerformance`, `inventoryReport`, and `inventorySummary`.

## 10. Settings
- `GET /api/settings` — Admin profile, runtime/SQLite system info, and project metadata.
- `PUT /api/settings/profile` — Update admin `name` and `email`.
- `PUT /api/settings/password` — Change password (`currentPassword`, `newPassword`, `confirmPassword`).
