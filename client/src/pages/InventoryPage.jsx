import { useEffect, useState } from 'react';
import { Boxes, Search, PlusCircle, AlertTriangle, Download, History } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../hooks/useAuth';
import Modal from '../components/Modal';
import ProductThumbnail from '../components/ProductThumbnail';
import StatusBadge from '../components/StatusBadge';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import { exportToCsv, formatCurrency, formatDateTime } from '../utils/formatters';

export default function InventoryPage() {
  const { showToast } = useToast();
  const { isEvaluator } = useAuth();
  const [activeTab, setActiveTab] = useState('stock'); // 'stock' | 'alerts' | 'history'
  const [inventory, setInventory] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [logs, setLogs] = useState([]);
  const [machines, setMachines] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [machineFilter, setMachineFilter] = useState('');
  const [changeTypeFilter, setChangeTypeFilter] = useState('');

  // Stock Update Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [stockForm, setStockForm] = useState({
    machine_id: '',
    product_id: '',
    change_type: 'Stock In',
    amount: 10,
    minimum_stock_level: '',
    slot_code: 'A1',
    notes: '',
  });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [invRes, alertRes, logRes, machRes, prodRes] = await Promise.all([
        api.get('/inventory', { params: { search, machine_id: machineFilter } }),
        api.get('/inventory/alerts'),
        api.get('/inventory/logs', {
          params: { search, machine_id: machineFilter, change_type: changeTypeFilter },
        }),
        api.get('/machines'),
        api.get('/products'),
      ]);
      setInventory(invRes.data.inventory);
      setAlerts(alertRes.data.alerts);
      setLogs(logRes.data.logs);
      setMachines(machRes.data.machines);
      setProducts(prodRes.data.products);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load inventory data.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(fetchAll, 200);
    return () => clearTimeout(timer);
  }, [search, machineFilter, changeTypeFilter]);

  const openStockModal = (prefill = null, defaultType = 'Stock In') => {
    setFormError('');
    if (prefill) {
      setStockForm({
        machine_id: String(prefill.machine_id),
        product_id: String(prefill.product_id),
        change_type: defaultType,
        amount: defaultType === 'Adjustment' ? prefill.quantity : 10,
        minimum_stock_level: String(prefill.minimum_stock_level),
        slot_code: prefill.slot_code || 'A1',
        notes: '',
      });
    } else {
      setStockForm({
        machine_id: machines[0]?.id ? String(machines[0].id) : '',
        product_id: products[0]?.id ? String(products[0].id) : '',
        change_type: defaultType,
        amount: 10,
        minimum_stock_level: '',
        slot_code: 'A1',
        notes: '',
      });
    }
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      await api.post('/inventory/update', {
        machine_id: Number(stockForm.machine_id),
        product_id: Number(stockForm.product_id),
        change_type: stockForm.change_type,
        amount: Number(stockForm.amount),
        new_quantity: Number(stockForm.amount),
        minimum_stock_level: stockForm.minimum_stock_level === '' ? undefined : Number(stockForm.minimum_stock_level),
        slot_code: stockForm.slot_code,
        notes: stockForm.notes,
      });
      showToast(`Inventory ${stockForm.change_type} recorded.`);
      setModalOpen(false);
      fetchAll();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to update inventory.'));
    } finally {
      setSaving(false);
    }
  };

  const handleExportInventoryCsv = () => {
    exportToCsv(
      'vend-track-inventory-report.csv',
      ['Machine Code', 'Machine Name', 'Slot', 'Product Code', 'Product Name', 'Category', 'Price (৳)', 'Quantity', 'Min Level', 'Status'],
      inventory.map((i) => [
        i.machine_code,
        i.machine_name,
        i.slot_code,
        i.product_code,
        i.product_name,
        i.category,
        i.price,
        i.quantity,
        i.minimum_stock_level,
        i.quantity === 0 ? 'Out of Stock' : i.is_low_stock ? 'Low Stock' : 'Healthy',
      ])
    );
    showToast('Inventory report exported as CSV.');
  };

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Inventory Management</h2>
          <p className="page-subtitle">Manage stock-in, stock-out, adjustments, low stock alerts, and audit history.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={handleExportInventoryCsv}>
            <Download size={16} /> Export Inventory Report
          </button>
          {!isEvaluator && (
            <button type="button" className="btn btn-primary" onClick={() => openStockModal(null, 'Stock In')}>
              <PlusCircle size={17} /> Update / Assign Stock
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <div className="tabs">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'stock' ? 'active' : ''}`}
            onClick={() => setActiveTab('stock')}
          >
            <Boxes size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Current Stock ({inventory.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'alerts' ? 'active' : ''}`}
            onClick={() => setActiveTab('alerts')}
          >
            <AlertTriangle size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Low Stock Alerts ({alerts.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => setActiveTab('history')}
          >
            <History size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Stock History ({logs.length})
          </button>
        </div>

        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="text"
              className="search-input"
              placeholder="Search machine, product, or notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select filter-select"
            value={machineFilter}
            onChange={(e) => setMachineFilter(e.target.value)}
          >
            <option value="">All Machines</option>
            {machines.map((m) => (
              <option key={m.id} value={m.id}>{m.machine_code} — {m.name}</option>
            ))}
          </select>
          {activeTab === 'history' && (
            <select
              className="select filter-select"
              value={changeTypeFilter}
              onChange={(e) => setChangeTypeFilter(e.target.value)}
            >
              <option value="">All Change Types</option>
              <option value="Stock In">Stock In</option>
              <option value="Stock Out">Stock Out</option>
              <option value="Adjustment">Adjustment</option>
              <option value="Sale">Sale</option>
            </select>
          )}
        </div>

        {loading ? (
          <LoadingState message="Loading inventory..." />
        ) : activeTab === 'stock' ? (
          inventory.length === 0 ? (
            <EmptyState title="No inventory records found" />
          ) : (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Machine</th>
                    <th>Slot</th>
                    <th>Product</th>
                    <th>Price</th>
                    <th>Quantity</th>
                    <th>Min Level</th>
                    <th>Status</th>
                    {!isEvaluator && <th>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {inventory.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className="code-pill">{item.machine_code}</span>{' '}
                        <span style={{ fontSize: '0.84rem' }}>{item.machine_name}</span>
                      </td>
                      <td><span className="code-pill">{item.slot_code || '—'}</span></td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <ProductThumbnail src={item.image_url} alt={item.product_name} size={36} />
                          <div>
                            <strong>{item.product_name}</strong>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              {item.product_code} • {item.category}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{formatCurrency(item.price)}</td>
                      <td><strong>{item.quantity}</strong></td>
                      <td>{item.minimum_stock_level}</td>
                      <td>
                        <StatusBadge
                          status={item.quantity === 0 ? 'Out of Stock' : item.is_low_stock ? 'Low Stock' : 'Healthy'}
                        />
                      </td>
                      {!isEvaluator && (
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openStockModal(item, 'Stock In')}
                            >
                              + In
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openStockModal(item, 'Stock Out')}
                            >
                              - Out
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openStockModal(item, 'Adjustment')}
                            >
                              Adjust
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'alerts' ? (
          alerts.length === 0 ? (
            <EmptyState title="No low stock alerts" description="All vending machine slots are adequately stocked." />
          ) : (
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Machine</th>
                    <th>Slot</th>
                    <th>Product</th>
                    <th>Current Qty</th>
                    <th>Min Threshold</th>
                    {!isEvaluator && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {alerts.map((a) => (
                    <tr key={a.id}>
                      <td><span className="code-pill">{a.machine_code}</span> {a.machine_name}</td>
                      <td><span className="code-pill">{a.slot_code || '—'}</span></td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <ProductThumbnail src={a.image_url} alt={a.product_name} size={32} />
                          <div>
                            <strong>{a.product_name}</strong>{' '}
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>({a.product_code})</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={a.quantity === 0 ? 'Out of Stock' : 'Low Stock'} />{' '}
                        <strong style={{ marginLeft: 6 }}>{a.quantity}</strong>
                      </td>
                      <td>{a.minimum_stock_level}</td>
                      {!isEvaluator && (
                        <td>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => openStockModal(a, 'Stock In')}
                          >
                            Restock Now
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : logs.length === 0 ? (
          <EmptyState title="No stock history logs found" />
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date & Time</th>
                  <th>Product</th>
                  <th>Machine</th>
                  <th>Change Type</th>
                  <th>Prev Qty</th>
                  <th>Change</th>
                  <th>New Qty</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {formatDateTime(log.created_at)}
                    </td>
                    <td>
                      <strong>{log.product_name}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{log.product_code}</div>
                    </td>
                    <td><span className="code-pill">{log.machine_code}</span> {log.machine_name}</td>
                    <td><StatusBadge status={log.change_type} /></td>
                    <td>{log.previous_quantity}</td>
                    <td>
                      <strong style={{ color: log.change_amount >= 0 ? 'var(--success)' : 'var(--danger)' }}>
                        {log.change_amount >= 0 ? `+${log.change_amount}` : log.change_amount}
                      </strong>
                    </td>
                    <td><strong>{log.new_quantity}</strong></td>
                    <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{log.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Stock Change Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Inventory Stock Operation"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="inventory-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Updating...' : 'Confirm Stock Update'}
            </button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="inventory-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Vending Machine *</label>
            <select
              className="select"
              value={stockForm.machine_id}
              onChange={(e) => setStockForm({ ...stockForm, machine_id: e.target.value })}
              required
            >
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.machine_code} — {m.name} ({m.current_stock}/{m.total_capacity})
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Product *</label>
            <select
              className="select"
              value={stockForm.product_id}
              onChange={(e) => setStockForm({ ...stockForm, product_id: e.target.value })}
              required
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.product_code} — {p.name} ({formatCurrency(p.price)})
                </option>
              ))}
            </select>
          </div>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Change Type *</label>
              <select
                className="select"
                value={stockForm.change_type}
                onChange={(e) => setStockForm({ ...stockForm, change_type: e.target.value })}
              >
                <option value="Stock In">Stock In (+)</option>
                <option value="Stock Out">Stock Out (-)</option>
                <option value="Adjustment">Stock Adjustment (Exact Qty)</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">
                {stockForm.change_type === 'Adjustment' ? 'New Exact Quantity *' : 'Quantity *'}
              </label>
              <input
                type="number"
                min={stockForm.change_type === 'Adjustment' ? '0' : '1'}
                className="input"
                value={stockForm.amount}
                onChange={(e) => setStockForm({ ...stockForm, amount: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Slot Code</label>
              <input
                type="text"
                className="input"
                value={stockForm.slot_code}
                onChange={(e) => setStockForm({ ...stockForm, slot_code: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Min Stock Level (optional)</label>
              <input
                type="number"
                min="0"
                className="input"
                placeholder="Keep existing"
                value={stockForm.minimum_stock_level}
                onChange={(e) => setStockForm({ ...stockForm, minimum_stock_level: e.target.value })}
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Notes</label>
            <input
              type="text"
              className="input"
              placeholder="e.g. Morning restock delivery"
              value={stockForm.notes}
              onChange={(e) => setStockForm({ ...stockForm, notes: e.target.value })}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
