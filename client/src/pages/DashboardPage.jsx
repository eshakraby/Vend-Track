import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Store,
  CheckCircle2,
  PowerOff,
  Package,
  Boxes,
  Receipt,
  DollarSign,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import api, { getErrorMessage } from '../services/api';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import { formatCurrency, formatDateTime } from '../utils/formatters';

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/dashboard');
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  if (loading) return <LoadingState message="Loading dashboard metrics..." />;

  if (error) {
    return (
      <div className="card">
        <div className="form-error">{error}</div>
        <button type="button" className="btn btn-primary" onClick={fetchDashboard}>
          <RefreshCw size={16} /> Retry
        </button>
      </div>
    );
  }

  const {
    stats,
    salesOverview,
    dailySales,
    recentTransactions,
    machineStatusOverview,
    lowStockAlerts,
  } = data;

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Operations Overview</h2>
          <p className="page-subtitle">
            Live database metrics across vending machines, inventory, and sales transactions.
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={fetchDashboard}>
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      {/* 8 Required KPI Stat Cards */}
      <div className="stats-grid">
        <StatCard
          label="Total Vending Machines"
          value={stats.totalMachines}
          helper={`${stats.maintenanceMachines} in maintenance`}
          icon={Store}
          tone="blue"
        />
        <StatCard
          label="Active Machines"
          value={stats.activeMachines}
          helper="Online & dispensing"
          icon={CheckCircle2}
          tone="green"
        />
        <StatCard
          label="Inactive Machines"
          value={stats.inactiveMachines}
          helper="Powered down / offline"
          icon={PowerOff}
          tone="slate"
        />
        <StatCard
          label="Total Products"
          value={stats.totalProducts}
          helper="Unique catalog SKUs"
          icon={Package}
          tone="teal"
        />
        <StatCard
          label="Total Stock"
          value={stats.totalStock}
          helper="Units across all machines"
          icon={Boxes}
          tone="blue"
        />
        <StatCard
          label="Total Transactions"
          value={stats.totalTransactions}
          helper={`${stats.completedTransactions} completed`}
          icon={Receipt}
          tone="teal"
        />
        <StatCard
          label="Total Sales Revenue"
          value={formatCurrency(stats.totalSalesRevenue)}
          helper="Completed purchases"
          icon={DollarSign}
          tone="green"
        />
        <StatCard
          label="Low Stock Products"
          value={stats.lowStockProducts}
          helper="At or below min threshold"
          icon={AlertTriangle}
          tone={stats.lowStockProducts > 0 ? 'amber' : 'green'}
        />
      </div>

      {/* Charts */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Sales Overview (Last 14 Days)</h3>
            <span className="badge badge-info">Revenue ($)</span>
          </div>
          {salesOverview.length === 0 ? (
            <EmptyState title="No sales data yet" description="Completed transactions will populate this chart." />
          ) : (
            <div style={{ width: '100%', height: 270 }}>
              <ResponsiveContainer>
                <AreaChart data={salesOverview} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip formatter={(val) => [formatCurrency(val), 'Revenue']} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    fill="url(#revGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Daily Sales (Last 7 Days)</h3>
            <span className="badge badge-teal">Revenue & Units</span>
          </div>
          {dailySales.length === 0 ? (
            <EmptyState title="No daily sales yet" description="Record a transaction to view daily totals." />
          ) : (
            <div style={{ width: '100%', height: 270 }}>
              <ResponsiveContainer>
                <BarChart data={dailySales} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    formatter={(val, name) =>
                      name === 'revenue' ? [formatCurrency(val), 'Revenue'] : [val, 'Units Sold']
                    }
                  />
                  <Bar dataKey="revenue" fill="#0d9488" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Machine Status Overview & Low Stock Alerts */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Machine Status Overview</h3>
            <Link to="/machines" className="btn btn-secondary btn-sm">
              Manage Machines
            </Link>
          </div>
          {machineStatusOverview.length === 0 ? (
            <EmptyState title="No machines configured" />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {machineStatusOverview.map((m) => {
                const pct = m.total_capacity > 0 ? Math.min(100, Math.round((m.current_stock / m.total_capacity) * 100)) : 0;
                const fillColor = pct < 25 ? '#d97706' : '#0d9488';
                return (
                  <div key={m.id} style={{ paddingBottom: 12, borderBottom: '1px solid #f1f5f9' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <div>
                        <span className="code-pill" style={{ marginRight: 8 }}>{m.machine_code}</span>
                        <strong style={{ fontSize: '0.9rem' }}>{m.name}</strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{m.location}</div>
                      </div>
                      <StatusBadge status={m.status} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div className="progress-track" style={{ flex: 1 }}>
                        <div className="progress-fill" style={{ width: `${pct}%`, backgroundColor: fillColor }} />
                      </div>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', minWidth: 85, textAlign: 'right' }}>
                        {m.current_stock} / {m.total_capacity} ({pct}%)
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Low Stock Alerts</h3>
            <Link to="/inventory" className="btn btn-secondary btn-sm">
              Restock Inventory
            </Link>
          </div>
          {lowStockAlerts.length === 0 ? (
            <EmptyState title="All stock levels healthy" description="No machine slots are below minimum threshold." />
          ) : (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Machine</th>
                    <th>Product</th>
                    <th>Stock</th>
                    <th>Min</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStockAlerts.map((alert) => (
                    <tr key={alert.inventory_id}>
                      <td>
                        <span className="code-pill">{alert.machine_code}</span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{alert.product_name}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Slot {alert.slot_code || '—'}</div>
                      </td>
                      <td>
                        <span className={`badge ${alert.quantity === 0 ? 'badge-danger' : 'badge-warning'}`}>
                          {alert.quantity} left
                        </span>
                      </td>
                      <td>{alert.minimum_stock_level}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions Table */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Recent Transactions</h3>
          <Link to="/transactions" className="btn btn-secondary btn-sm">
            View All Transactions
          </Link>
        </div>
        {recentTransactions.length === 0 ? (
          <EmptyState title="No transactions recorded" description="Simulate a purchase from the Transactions page." />
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Transaction ID</th>
                  <th>Machine</th>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Date & Time</th>
                </tr>
              </thead>
              <tbody>
                {recentTransactions.map((t) => (
                  <tr key={t.id}>
                    <td><span className="code-pill">{t.transaction_code}</span></td>
                    <td>{t.machine_code} — {t.machine_name}</td>
                    <td>{t.product_name}</td>
                    <td>{t.quantity}</td>
                    <td><strong>{formatCurrency(t.total_amount)}</strong></td>
                    <td><StatusBadge status={t.payment_method} /></td>
                    <td><StatusBadge status={t.status} /></td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>{formatDateTime(t.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
