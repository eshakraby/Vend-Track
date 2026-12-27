# Vend-Track — Database Schema Documentation

Vend-Track uses **SQLite** with `PRAGMA foreign_keys = ON` and `WAL` journal mode. The schema is defined in `server/database/schema.sql`.

---

## Tables & Relationships

### 1. `users`
Stores administrator accounts with securely hashed passwords.
- **Primary Key:** `id`
- **Unique Constraints:** `email`
- **Columns:** `id`, `name`, `email`, `password_hash`, `role`, `created_at`, `updated_at`

### 2. `machines`
Stores vending machine units, physical locations, capacity, and operational status.
- **Primary Key:** `id`
- **Unique Constraints:** `machine_code`
- **Check Constraints:** `status IN ('Active', 'Inactive', 'Maintenance')`, `total_capacity > 0`
- **Columns:** `id`, `machine_code`, `name`, `location`, `status`, `installation_date`, `total_capacity`, `last_activity`, `notes`, `created_at`, `updated_at`

### 3. `products`
Stores master product catalog information.
- **Primary Key:** `id`
- **Unique Constraints:** `product_code`
- **Check Constraints:** `price >= 0`, `minimum_stock_level >= 0`
- **Columns:** `id`, `product_code`, `name`, `category`, `price`, `minimum_stock_level`, `expiry_date`, `description`, `created_at`, `updated_at`

### 4. `inventory`
Bridge/junction table implementing the **many-to-many** relationship between `machines` and `products`.
- **Primary Key:** `id`
- **Foreign Keys:**
  - `machine_id` → `machines(id) ON DELETE CASCADE`
  - `product_id` → `products(id) ON DELETE CASCADE`
- **Unique Constraints:** `UNIQUE (machine_id, product_id)`
- **Check Constraints:** `quantity >= 0` (ensures stock can never become negative), `minimum_stock_level >= 0`

### 5. `transactions`
Records every simulated vending machine purchase.
- **Primary Key:** `id`
- **Foreign Keys:**
  - `machine_id` → `machines(id) ON DELETE RESTRICT`
  - `product_id` → `products(id) ON DELETE RESTRICT`
- **Unique Constraints:** `transaction_code`, `idempotency_key`
- **Check Constraints:** `quantity > 0`, `unit_price >= 0`, `total_amount >= 0`, `payment_method IN ('Cash', 'Mobile Banking')`, `status IN ('Completed', 'Failed', 'Cancelled')`

### 6. `inventory_logs`
Immutable audit log tracking every change in inventory levels.
- **Primary Key:** `id`
- **Foreign Keys:**
  - `product_id` → `products(id) ON DELETE CASCADE`
  - `machine_id` → `machines(id) ON DELETE CASCADE`
- **Check Constraints:** `previous_quantity >= 0`, `new_quantity >= 0`, `change_type IN ('Stock In', 'Stock Out', 'Adjustment', 'Sale')`

---

## Relationship Summary

1. **One Machine ↔ Many Products (via `inventory`)**: One machine can hold multiple products, and one product can be stocked across multiple machines.
2. **One Machine → Many Transactions**: Every transaction references the machine that dispensed the item. `ON DELETE RESTRICT` preserves financial audit history.
3. **One Product → Many Transactions**: Every transaction references the purchased product.
4. **Inventory & Transactions Atomicity**: Successful sales run inside `BEGIN IMMEDIATE ... COMMIT` so transaction insertion, stock deduction, and `inventory_logs` creation succeed or roll back together.
