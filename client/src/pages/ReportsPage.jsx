import { useEffect, useState } from 'react';
import { BarChart3, Download, Printer, Banknote, ShoppingBag, TrendingUp, Boxes } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import api, { getErrorMessage } from '../services/api';
import { useToast } from '../hooks/useToast';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import { exportToCsv, formatCurrency } from '../utils/formatters';

const PIE_COLORS = ['#2563eb', '#0d9488', '#f59e0b', '#64748b'];

export default function ReportsPage() {
  const { showToast } = useToast();
  const [period, setPeriod] = useState('daily'); // daily | weekly | monthly
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [activeTab, setActiveTab] = useState('sales'); // sales | products | machines | inventory
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchReport = async () => {
    setLoading(true);
    try {
      const res = await api.get('/reports/overview', {
        params: { period, start_date: startDate, end_date: endDate },
      });
      setReport(res.data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load analytics report.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [period, startDate, endDate]);

  const handleExportCsv = () => {
    if (!report) return;
    if (activeTab === 'sales') {
      exportToCsv(
        `vend-track-${period}-sales-report.csv`,
        ['Period', 'Completed Transactions', 'Units Sold', 'Revenue (৳)'],
        report.salesSeries.map((r) => [r.label, r.transactions, r.unitsSold, r.revenue])
      );
    } else if (activeTab === 'products') {
      exportToCsv(
        'vend-track-product-sales-report.csv',
        ['Product Code', 'Product Name', 'Category', 'Current Price (৳)', 'Transactions', 'Units Sold', 'Total Revenue (৳)'],
        report.productSales.map((p) => [p.product_code, p.name, p.category, p.current_price, p.transaction_count, p.units_sold, p.total_revenue])
      );
    } else if (activeTab === 'machines') {
      exportToCsv(
        'vend-track-machine-performance-report.csv',
        ['Machine Code', 'Machine Name', 'Location', 'Status', 'Stock', 'Capacity', 'Transactions', 'Units Sold', 'Revenue (৳)'],
        report.machinePerformance.map((m) => [
          m.machine_code,
          m.name,
          m.location,
          m.status,
          m.current_stock,
          m.total_capacity,
          m.completed_transactions,
          m.units_sold,
          m.total_revenue,
        ])
      );
    } else {
      exportToCsv(
        'vend-track-inventory-valuation-report.csv',
        ['Machine Code', 'Machine Name', 'Slot', 'Product Code', 'Product Name', 'Category', 'Quantity', 'Min Level', 'Unit Price (৳)', 'Stock Value (৳)', 'Status'],
        report.inventoryReport.map((i) => [
          i.machine_code,
          i.machine_name,
          i.slot_code,
          i.product_code,
          i.product_name,
          i.category,
          i.quantity,
          i.minimum_stock_level,
          i.price,
          i.stock_value,
          i.stock_status,
        ])
      );
    }
    showToast('Report exported as CSV.');
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading && !report) return <LoadingState message="Generating reports from database..." />;

  const summary = report?.summary || {};
  const invSummary = report?.inventorySummary || {};

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Reports & Analytics</h2>
          <p className="page-subtitle">
            Daily, weekly, and monthly revenue, product performance, machine output, and inventory valuation.
          </p>
        </div>
        <div className="no-print" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv}>
            <Download size={16} /> Export CSV
          </button>
          <button type="button" className="btn btn-primary" onClick={handlePrint}>
            <Printer size={16} /> Print Report
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card no-print" style={{ marginBottom: 20 }}>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="form-label">Report Period:</span>
            <select
              className="select filter-select"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              <option value="daily">Daily Sales Report</option>
              <option value="weekly">Weekly Sales Report</option>
              <option value="monthly">Monthly Sales Report</option>
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="form-label">From:</span>
            <input
              type="date"
              className="input"
              style={{ width: 'auto' }}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="form-label">To:</span>
            <input
              type="date"
              className="input"
              style={{ width: 'auto' }}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          {(startDate || endDate) && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
            >
              Clear Dates
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="stats-grid">
        <StatCard
          label="Total Revenue"
          value={formatCurrency(summary.totalRevenue)}
          helper={`${summary.completedTransactions || 0} completed orders`}
          icon={Banknote}
          tone="green"
        />
        <StatCard
          label="Units Sold"
          value={summary.totalUnitsSold || 0}
          helper={`Across ${summary.totalTransactions || 0} total txns`}
          icon={ShoppingBag}
          tone="blue"
        />
        <StatCard
          label="Average Order Value"
          value={formatCurrency(summary.avgOrderValue)}
          helper={`${summary.failedTransactions || 0} failed • ${summary.cancelledTransactions || 0} cancelled`}
          icon={TrendingUp}
          tone="teal"
        />
        <StatCard
          label="Inventory Valuation"
          value={formatCurrency(invSummary.totalValue)}
          helper={`${invSummary.totalUnits || 0} units • ${invSummary.lowStockItems || 0} low stock`}
          icon={Boxes}
          tone="amber"
        />
      </div>

      {/* Charts */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title" style={{ textTransform: 'capitalize' }}>
              {period} Sales Revenue
            </h3>
            <BarChart3 size={18} color="var(--blue-600)" />
          </div>
          {report.salesSeries.length === 0 ? (
            <EmptyState title="No sales in selected date range" />
          ) : (
            <div style={{ width: '100%', height: 270 }}>
              <ResponsiveContainer>
                <BarChart data={report.salesSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip formatter={(val) => formatCurrency(val)} />
                  <Bar dataKey="revenue" name="Revenue" fill="#2563eb" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Revenue by Payment Method</h3>
          </div>
          {report.paymentBreakdown.length === 0 ? (
            <EmptyState title="No completed transactions in range" />
          ) : (
            <div style={{ width: '100%', height: 270 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={report.paymentBreakdown}
                    dataKey="revenue"
                    nameKey="method"
                    cx="50%"
                    cy="50%"
                    outerRadius={90}
                    label={({ method, revenue }) => `${method}: ${formatCurrency(revenue)}`}
                  >
                    {report.paymentBreakdown.map((entry, index) => (
                      <Cell key={entry.method} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val) => formatCurrency(val)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Detailed Report Tabs */}
      <div className="card">
        <div className="tabs no-print">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'sales' ? 'active' : ''}`}
            onClick={() => setActiveTab('sales')}
          >
            {period.charAt(0).toUpperCase() + period.slice(1)} Sales Report
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'products' ? 'active' : ''}`}
            onClick={() => setActiveTab('products')}
          >
            Product Sales Report
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'machines' ? 'active' : ''}`}
            onClick={() => setActiveTab('machines')}
          >
            Machine Performance Report
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'inventory' ? 'active' : ''}`}
            onClick={() => setActiveTab('inventory')}
          >
            Inventory Report
          </button>
        </div>

        {activeTab === 'sales' && (
          report.salesSeries.length === 0 ? (
            <EmptyState title="No period sales records" />
          ) : (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Period</th>
                    <th>Completed Transactions</th>
                    <th>Units Sold</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {report.salesSeries.map((row) => (
                    <tr key={row.label}>
                      <td><span className="code-pill">{row.label}</span></td>
                      <td>{row.transactions}</td>
                      <td>{row.unitsSold}</td>
                      <td><strong>{formatCurrency(row.revenue)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {activeTab === 'products' && (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product Code</th>
                  <th>Product Name</th>
                  <th>Category</th>
                  <th>Unit Price</th>
                  <th>Transactions</th>
                  <th>Units Sold</th>
                  <th>Total Revenue</th>
                </tr>
              </thead>
              <tbody>
                {report.productSales.map((p) => (
                  <tr key={p.id}>
                    <td><span className="code-pill">{p.product_code}</span></td>
                    <td><strong>{p.name}</strong></td>
                    <td>{p.category}</td>
                    <td>{formatCurrency(p.current_price)}</td>
                    <td>{p.transaction_count}</td>
                    <td>{p.units_sold}</td>
                    <td><strong>{formatCurrency(p.total_revenue)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'machines' && (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Machine Code</th>
                  <th>Machine Name</th>
                  <th>Status</th>
                  <th>Stock / Capacity</th>
                  <th>Transactions</th>
                  <th>Units Sold</th>
                  <th>Total Revenue</th>
                </tr>
              </thead>
              <tbody>
                {report.machinePerformance.map((m) => (
                  <tr key={m.id}>
                    <td><span className="code-pill">{m.machine_code}</span></td>
                    <td>
                      <strong>{m.name}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{m.location}</div>
                    </td>
                    <td><StatusBadge status={m.status} /></td>
                    <td>{m.current_stock} / {m.total_capacity}</td>
                    <td>{m.completed_transactions}</td>
                    <td>{m.units_sold}</td>
                    <td><strong>{formatCurrency(m.total_revenue)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'inventory' && (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Machine</th>
                  <th>Slot</th>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Min Level</th>
                  <th>Unit Price</th>
                  <th>Stock Value</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {report.inventoryReport.map((item) => (
                  <tr key={item.id}>
                    <td><span className="code-pill">{item.machine_code}</span> {item.machine_name}</td>
                    <td><span className="code-pill">{item.slot_code || '—'}</span></td>
                    <td><strong>{item.product_name}</strong></td>
                    <td>{item.quantity}</td>
                    <td>{item.minimum_stock_level}</td>
                    <td>{formatCurrency(item.price)}</td>
                    <td><strong>{formatCurrency(item.stock_value)}</strong></td>
                    <td><StatusBadge status={item.stock_status} /></td>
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
