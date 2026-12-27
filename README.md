# Vend-Track: Vending Machine Management & Transaction System

**Vend-Track** is a full-stack web-based **Vending Machine Management & Transaction System** built as a University CSE Final-Year Project. It provides an administrator with a modern SaaS dashboard to manage vending machines, product catalogs, multi-machine inventory, simulated purchase transactions, machine health monitoring, and downloadable analytics reports.

---

## 1. Project Objectives

1. Centralize management of distributed vending machines (locations, capacities, and operational status).
2. Manage a relational product catalog with pricing, minimum stock thresholds, expiry dates, and machine slot assignments.
3. Maintain an accurate, atomic inventory system with full audit history (`inventory_logs`) and zero negative-stock guarantees.
4. Simulate vending machine purchases (`Cash` and `Mobile Banking`) using SQLite atomic transactions and idempotency protection.
5. Provide real-time database-driven dashboards, low-stock alerts, simulated machine monitoring, and exportable/printable reports.
6. Secure administrative access using `bcryptjs` password hashing and JWT authentication.

---

## 2. Key Features

- **Authentication System**: Admin login/logout, JWT-protected API & frontend routes, form validation, and error feedback.
- **Admin Dashboard**: 8 live KPI cards, Sales Overview chart (14 days), Daily Sales bar chart (7 days), Machine Status Overview, Low Stock Alerts, and Recent Transactions table.
- **Vending Machine Management**: Full CRUD, search, status filter (`Active`, `Inactive`, `Maintenance`), quick status toggle, and machine detail inspection modal.
- **Product Management**: Full CRUD, search, category/machine/low-stock filters, quick price updates, stock management modal, and low-stock warning badges.
- **Inventory Management**: Stock In, Stock Out, Stock Adjustment, Low Stock Alerts tab, full Stock History (`inventory_logs`), negative-stock & capacity protection, and CSV export.
- **Transaction Management**: Interactive purchase simulator (select machine, stocked product, quantity, payment method, and simulated outcome), idempotency key duplicate-submission protection, search, multi-filter (date range, machine, payment method, status), and transaction cancellation with stock restoration.
- **Machine Monitoring**: Simulated telemetry cards displaying machine status, location, SKU availability, stock capacity bars, last activity, and maintenance status.
- **Reports & Analytics**: Daily, Weekly, and Monthly sales reports, Product Sales report, Machine Performance report, Inventory Valuation report, Recharts visualizations, CSV export, and print-friendly layout.
- **Settings**: Admin profile update, secure password change, live runtime/database info, and project metadata.

---

## 3. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React.js 18, Vite 6, React Router DOM, HTML5, CSS3, Recharts, Lucide React, Axios |
| **Backend** | Node.js (v24+), Express.js, REST API, JWT (`jsonwebtoken`), `bcryptjs`, `dotenv`, `cors` |
| **Database** | SQLite (via Node.js built-in `node:sqlite` `DatabaseSync` with `PRAGMA foreign_keys = ON`) |

---

## 4. System Requirements

- **Node.js**: v22.5+ or v24+ (tested on Node `v24.20.0` — built-in `node:sqlite` requires no C++ compiler or `node-gyp`)
- **npm**: v10+
- **Browser**: Modern Chrome, Edge, Firefox, or Safari

---

## 5. Project Structure

```text
vend-track/
├── client/                     # React + Vite frontend
│   ├── src/
│   │   ├── components/         # Reusable UI (Modal, StatCard, StatusBadge, Toasts, etc.)
│   │   ├── hooks/              # AuthContext & ToastContext
│   │   ├── layouts/            # Dark sidebar + responsive Admin Dashboard layout
│   │   ├── pages/              # Dashboard, Machines, Products, Inventory, Transactions, Monitoring, Reports, Settings, Login
│   │   ├── services/           # Axios instance with JWT interceptor
│   │   ├── utils/              # Currency, date, and CSV export helpers
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── vite.config.js
│   └── package.json
├── server/                     # Node.js + Express REST API
│   ├── controllers/            # Business logic per module
│   ├── database/
│   │   ├── schema.sql          # Relational SQLite schema (6 tables + indexes)
│   │   ├── db.js               # SQLite connection & atomic transaction helper
│   │   └── seed.js             # Database seed script
│   ├── middleware/             # JWT auth & centralized error handling
│   ├── routes/                 # Express route definitions
│   ├── tests/                  # Automated integration tests (node:test)
│   ├── utils/                  # Code generators & input validators
│   ├── .env
│   ├── server.js
│   └── package.json
├── docs/
│   ├── DATABASE_SCHEMA.md
│   ├── API_DOCUMENTATION.md
│   └── PROJECT_REPORT_OUTLINE.md
├── .env.example
├── package.json
└── README.md
```

---

## 6. Installation Guide

1. **Install backend and frontend dependencies:**
   ```bash
   npm run install:all
   ```
   *(Or manually run `npm install` inside both `server/` and `client/`.)*

2. **Configure environment variables:**
   Copy `.env.example` to `server/.env` (a working `server/.env` is already included for local development):
   ```env
   PORT=5000
   JWT_SECRET=vend_track_university_project_jwt_secret_2026
   JWT_EXPIRES_IN=24h
   DB_PATH=./database/vendtrack.db
   CLIENT_URL=http://localhost:5173
   ```

3. **Initialize and seed the SQLite database:**
   ```bash
   npm run seed
   ```
   This inserts:
   - 1 Admin account
   - 5 Vending Machines
   - 15 Products
   - 27 Inventory slot records
   - 26 Sample Transactions (past 14 days)
   - Initial & sales Inventory History (`inventory_logs`)

---

## 7. How to Run the Project

Open two terminals from the project root (`d:\Vend-Track`):

**Terminal 1 — Start Backend API (port 5000):**
```bash
npm run dev:server
```

**Terminal 2 — Start Frontend Dev Server (port 5173):**
```bash
npm run dev:client
```

Then open your browser at **http://localhost:5173**.

To run the automated API integration tests:
```bash
npm test --prefix server
```

---

## 8. Default Admin Credentials

- **Email:** `admin@vendtrack.com`
- **Password:** `Admin123!`

*(Created via `server/database/seed.js` using `bcryptjs` hashing; never hardcoded in frontend code.)*

---

## 9. Database Description & ER Diagram

Vend-Track uses a normalized SQLite relational schema with 6 tables:
- `users`: Administrator credentials (`password_hash` via bcrypt).
- `machines`: Vending machine metadata, status (`Active`, `Inactive`, `Maintenance`), and capacity.
- `products`: Product catalog, price, minimum stock threshold, and expiry date.
- `inventory`: Junction table linking `machines` and `products` (many-to-many) with slot code, quantity (`>= 0`), and min level.
- `transactions`: Purchase records linked to `machines` and `products`, with payment method (`Cash`, `Mobile Banking`), status (`Completed`, `Failed`, `Cancelled`), and unique `idempotency_key`.
- `inventory_logs`: Immutable audit trail of every stock movement (`Stock In`, `Stock Out`, `Adjustment`, `Sale`).

```mermaid
erDiagram
    USERS {
        int id PK
        string name
        string email UK
        string password_hash
        string role
        datetime created_at
    }
    MACHINES {
        int id PK
        string machine_code UK
        string name
        string location
        string status
        date installation_date
        int total_capacity
        datetime last_activity
    }
    PRODUCTS {
        int id PK
        string product_code UK
        string name
        string category
        float price
        int minimum_stock_level
        date expiry_date
    }
    INVENTORY {
        int id PK
        int machine_id FK
        int product_id FK
        int quantity
        int minimum_stock_level
        string slot_code
        datetime updated_at
    }
    TRANSACTIONS {
        int id PK
        string transaction_code UK
        int machine_id FK
        int product_id FK
        int quantity
        float unit_price
        float total_amount
        string payment_method
        string status
        string idempotency_key UK
        datetime created_at
    }
    INVENTORY_LOGS {
        int id PK
        int product_id FK
        int machine_id FK
        int previous_quantity
        int new_quantity
        int change_amount
        string change_type
        string notes
        datetime created_at
    }

    MACHINES ||--o{ INVENTORY : "stocks"
    PRODUCTS ||--o{ INVENTORY : "stored in"
    MACHINES ||--o{ TRANSACTIONS : "processes"
    PRODUCTS ||--o{ TRANSACTIONS : "sold in"
    MACHINES ||--o{ INVENTORY_LOGS : "tracks"
    PRODUCTS ||--o{ INVENTORY_LOGS : "audits"
```

---

## 10. Documentation & Report Files

- **Database Schema Documentation:** [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md)
- **REST API Documentation:** [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md)
- **University Project Report Outline:** [docs/PROJECT_REPORT_OUTLINE.md](docs/PROJECT_REPORT_OUTLINE.md)

---

## 11. Project Screenshots Instructions

When preparing screenshots for your university project report or presentation:
1. Run both servers (`npm run dev:server` and `npm run dev:client`) and open `http://localhost:5173`.
2. Capture **Login Page** (`1280×800`) showing clean validation and branding.
3. Log in and capture **Admin Dashboard** showing all 8 KPI cards, Sales Overview area chart, Daily Sales bar chart, Low Stock Alerts, and Recent Transactions.
4. Capture **Vending Machines** modal & Machine Details view.
5. Capture **Products** and **Inventory** (including Stock History logs).
6. Capture **Transactions** after simulating a purchase to demonstrate live stock reduction and transaction ID generation.
7. Capture **Monitoring** and **Reports** (including chart + CSV/Print buttons).
8. Capture **Mobile Responsive View** (`390×844` in browser DevTools) showing the collapsible sidebar drawer.
