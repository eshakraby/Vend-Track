import { useEffect, useState } from 'react';
import { Plus, Search, Eye, Edit2, Trash2 } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../hooks/useAuth';
import Modal from '../components/Modal';
import ProductThumbnail from '../components/ProductThumbnail';
import StatusBadge from '../components/StatusBadge';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import { formatCurrency, formatDate, formatDateTime } from '../utils/formatters';

const EMPTY_FORM = {
  machine_code: '',
  name: '',
  location: '',
  status: 'Active',
  installation_date: new Date().toISOString().slice(0, 10),
  total_capacity: 100,
  notes: '',
};

export default function MachinesPage() {
  const { showToast } = useToast();
  const { isEvaluator } = useAuth();
  const [machines, setMachines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [detailMachine, setDetailMachine] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchMachines = async () => {
    setLoading(true);
    try {
      const res = await api.get('/machines', {
        params: { search, status: statusFilter },
      });
      setMachines(res.data.machines);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to fetch machines.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(fetchMachines, 200);
    return () => clearTimeout(timer);
  }, [search, statusFilter]);

  const openCreateModal = () => {
    setEditingMachine(null);
    setFormData({ ...EMPTY_FORM, installation_date: new Date().toISOString().slice(0, 10) });
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (machine) => {
    setEditingMachine(machine);
    setFormData({
      machine_code: machine.machine_code,
      name: machine.name,
      location: machine.location,
      status: machine.status,
      installation_date: machine.installation_date,
      total_capacity: machine.total_capacity,
      notes: machine.notes || '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.name.trim() || !formData.location.trim()) {
      setFormError('Machine name and location are required.');
      return;
    }
    if (Number(formData.total_capacity) <= 0) {
      setFormError('Total capacity must be greater than 0.');
      return;
    }

    setSaving(true);
    try {
      if (editingMachine) {
        await api.put(`/machines/${editingMachine.id}`, formData);
        showToast('Vending machine updated successfully.');
      } else {
        await api.post('/machines', formData);
        showToast('Vending machine added successfully.');
      }
      setFormOpen(false);
      fetchMachines();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to save machine.'));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (machine, newStatus) => {
    try {
      await api.patch(`/machines/${machine.id}/status`, { status: newStatus });
      showToast(`${machine.machine_code} marked as ${newStatus}.`);
      fetchMachines();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update status.'), 'error');
    }
  };

  const handleDelete = async (machine) => {
    if (!window.confirm(`Delete vending machine ${machine.machine_code} (${machine.name})?`)) {
      return;
    }
    try {
      await api.delete(`/machines/${machine.id}`);
      showToast('Vending machine deleted.');
      fetchMachines();
    } catch (err) {
      showToast(getErrorMessage(err, 'Unable to delete machine.'), 'error');
    }
  };

  const openDetails = async (machine) => {
    setDetailLoading(true);
    setDetailMachine({ machine, products: [], recentTransactions: [] });
    try {
      const res = await api.get(`/machines/${machine.id}`);
      setDetailMachine(res.data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load machine details.'), 'error');
      setDetailMachine(null);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Vending Machine Management</h2>
          <p className="page-subtitle">Add, monitor, and manage vending machine locations, capacities, and statuses.</p>
        </div>
        {!isEvaluator && (
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={17} /> Add Vending Machine
          </button>
        )}
      </div>

      <div className="card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="text"
              className="search-input"
              placeholder="Search by machine ID, name, or location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="Maintenance">Maintenance</option>
          </select>
        </div>

        {loading ? (
          <LoadingState message="Loading vending machines..." />
        ) : machines.length === 0 ? (
          <EmptyState title="No vending machines found" description="Try clearing filters or add a new machine." />
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Machine ID</th>
                  <th>Machine Name</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Install Date</th>
                  <th>Stock / Capacity</th>
                  {!isEvaluator && <th>Quick Status</th>}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {machines.map((m) => (
                  <tr key={m.id}>
                    <td><span className="code-pill">{m.machine_code}</span></td>
                    <td><strong>{m.name}</strong></td>
                    <td style={{ color: 'var(--text-secondary)' }}>{m.location}</td>
                    <td><StatusBadge status={m.status} /></td>
                    <td>{formatDate(m.installation_date)}</td>
                    <td>
                      <strong>{m.current_stock}</strong> / {m.total_capacity}
                      <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginLeft: 6 }}>
                        ({m.product_count} SKUs)
                      </span>
                    </td>
                    {!isEvaluator && (
                      <td>
                        <select
                          className="select"
                          style={{ padding: '4px 8px', fontSize: '0.78rem', width: 'auto' }}
                          value={m.status}
                          onChange={(e) => handleStatusChange(m, e.target.value)}
                        >
                          <option value="Active">Active</option>
                          <option value="Inactive">Inactive</option>
                          <option value="Maintenance">Maintenance</option>
                        </select>
                      </td>
                    )}
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="btn-icon" title="View Details" onClick={() => openDetails(m)}>
                          <Eye size={15} />
                        </button>
                        {!isEvaluator && (
                          <>
                            <button type="button" className="btn-icon" title="Edit Machine" onClick={() => openEditModal(m)}>
                              <Edit2 size={15} />
                            </button>
                            <button type="button" className="btn-icon danger" title="Delete Machine" onClick={() => handleDelete(m)}>
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Machine Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingMachine ? `Edit Machine (${editingMachine.machine_code})` : 'Add New Vending Machine'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="machine-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingMachine ? 'Save Changes' : 'Create Machine'}
            </button>
          </>
        }
      >
        {formError && <div className="form-error">{formError}</div>}
        <form id="machine-form" onSubmit={handleSave}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Machine Code (optional auto)</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. VM-106"
                value={formData.machine_code}
                onChange={(e) => setFormData({ ...formData, machine_code: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Status</label>
              <select
                className="select"
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Maintenance">Maintenance</option>
              </select>
            </div>
            <div className="form-group full">
              <label className="form-label">Machine Name *</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Science Annex Lobby"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group full">
              <label className="form-label">Location *</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Science Building, 1st Floor"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Installation Date *</label>
              <input
                type="date"
                className="input"
                value={formData.installation_date}
                onChange={(e) => setFormData({ ...formData, installation_date: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Total Capacity (units) *</label>
              <input
                type="number"
                min="1"
                className="input"
                value={formData.total_capacity}
                onChange={(e) => setFormData({ ...formData, total_capacity: e.target.value })}
                required
              />
            </div>
            <div className="form-group full">
              <label className="form-label">Notes</label>
              <textarea
                rows="2"
                className="textarea"
                placeholder="Optional location or maintenance notes..."
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Machine Details Modal */}
      <Modal
        isOpen={Boolean(detailMachine)}
        onClose={() => setDetailMachine(null)}
        title={detailMachine ? `${detailMachine.machine.machine_code} — ${detailMachine.machine.name}` : 'Machine Details'}
        wide
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setDetailMachine(null)}>
            Close
          </button>
        }
      >
        {detailLoading ? (
          <LoadingState message="Loading machine inventory & activity..." />
        ) : detailMachine ? (
          <div>
            <div className="form-grid" style={{ marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Location</div>
                <strong>{detailMachine.machine.location}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Status & Stock</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <StatusBadge status={detailMachine.machine.status} />
                  <span>{detailMachine.machine.current_stock} / {detailMachine.machine.total_capacity} units</span>
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Installed</div>
                <span>{formatDate(detailMachine.machine.installation_date)}</span>
              </div>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Last Activity</div>
                <span>{formatDateTime(detailMachine.machine.last_activity)}</span>
              </div>
            </div>

            <h4 style={{ fontSize: '0.92rem', fontWeight: 600, marginBottom: 8 }}>Stocked Products</h4>
            {detailMachine.products.length === 0 ? (
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 16 }}>
                No products assigned to this machine yet.
              </p>
            ) : (
              <div className="table-responsive" style={{ marginBottom: 18 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Slot</th>
                      <th>Product</th>
                      <th>Price</th>
                      <th>Qty</th>
                      <th>Min Level</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailMachine.products.map((p) => (
                      <tr key={p.inventory_id}>
                        <td><span className="code-pill">{p.slot_code || '—'}</span></td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <ProductThumbnail src={p.image_url} alt={p.name} size={32} />
                            <span>{p.name}</span>
                          </div>
                        </td>
                        <td>{formatCurrency(p.price)}</td>
                        <td>
                          <span className={`badge ${p.quantity <= p.minimum_stock_level ? 'badge-warning' : 'badge-success'}`}>
                            {p.quantity}
                          </span>
                        </td>
                        <td>{p.minimum_stock_level}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <h4 style={{ fontSize: '0.92rem', fontWeight: 600, marginBottom: 8 }}>Recent Transactions</h4>
            {detailMachine.recentTransactions.length === 0 ? (
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>No transactions yet.</p>
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Product</th>
                      <th>Qty</th>
                      <th>Total</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailMachine.recentTransactions.map((t) => (
                      <tr key={t.id}>
                        <td><span className="code-pill">{t.transaction_code}</span></td>
                        <td>{t.product_name}</td>
                        <td>{t.quantity}</td>
                        <td>{formatCurrency(t.total_amount)}</td>
                        <td><StatusBadge status={t.status} /></td>
                        <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{formatDateTime(t.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
