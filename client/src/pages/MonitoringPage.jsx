import { useEffect, useState } from 'react';
import { Activity, MapPin, RefreshCw, Wrench, PackageCheck } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../hooks/useAuth';
import StatusBadge from '../components/StatusBadge';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import { formatDateTime } from '../utils/formatters';

export default function MonitoringPage() {
  const { showToast } = useToast();
  const { isEvaluator } = useAuth();
  const [machines, setMachines] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchMonitoring = async () => {
    setLoading(true);
    try {
      const res = await api.get('/monitoring');
      setMachines(res.data.machines);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load monitoring data.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMonitoring();
  }, []);

  const handleQuickStatus = async (machine, status) => {
    try {
      await api.patch(`/machines/${machine.id}/status`, { status });
      showToast(`${machine.machine_code} status changed to ${status}.`);
      fetchMonitoring();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to change status.'), 'error');
    }
  };

  const filtered = statusFilter
    ? machines.filter((m) => m.status === statusFilter)
    : machines;

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Machine Monitoring</h2>
          <p className="page-subtitle">
            Simulated real-time monitoring of machine status, stock capacity, product availability, and maintenance alerts.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <select
            className="select filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Machines</option>
            <option value="Active">Active</option>
            <option value="Maintenance">Maintenance</option>
            <option value="Inactive">Inactive</option>
          </select>
          <button type="button" className="btn btn-secondary" onClick={fetchMonitoring}>
            <RefreshCw size={16} /> Refresh Status
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingState message="Loading machine telemetry..." />
      ) : filtered.length === 0 ? (
        <EmptyState title="No machines match filter" />
      ) : (
        <div className="grid-2">
          {filtered.map((m) => {
            const pct = m.capacity_percent || 0;
            const barColor = pct < 25 ? '#dc2626' : pct < 50 ? '#d97706' : '#0d9488';

            return (
              <div key={m.id} className="card">
                <div className="card-header">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="code-pill">{m.machine_code}</span>
                      <h3 className="card-title">{m.name}</h3>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 4 }}>
                      <MapPin size={14} /> {m.location}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                    <StatusBadge status={m.status} />
                    <StatusBadge status={m.maintenance_status} />
                  </div>
                </div>

                {/* Capacity Bar */}
                <div style={{ marginBottom: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 5 }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Stock Level & Capacity</span>
                    <strong>{m.current_stock} / {m.total_capacity} units ({pct}%)</strong>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${Math.min(100, pct)}%`, backgroundColor: barColor }} />
                  </div>
                </div>

                {/* Telemetry Stats */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 10,
                    padding: '10px 12px',
                    backgroundColor: '#f8fafc',
                    borderRadius: 8,
                    marginBottom: 14,
                    fontSize: '0.8rem',
                  }}
                >
                  <div>
                    <div style={{ color: 'var(--text-muted)' }}>Available SKUs</div>
                    <strong style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <PackageCheck size={14} color="var(--teal-600)" />
                      {m.available_skus} / {m.total_skus}
                    </strong>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)' }}>Low / Out Slots</div>
                    <strong style={{ color: m.low_stock_skus + m.out_of_stock_skus > 0 ? 'var(--warning)' : 'var(--success)' }}>
                      {m.low_stock_skus} low • {m.out_of_stock_skus} out
                    </strong>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)' }}>Last Activity</div>
                    <strong>{formatDateTime(m.last_activity)}</strong>
                  </div>
                </div>

                {/* Product Slots Pill List */}
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
                    SLOT AVAILABILITY
                  </div>
                  {m.items.length === 0 ? (
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No products loaded.</span>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {m.items.map((item) => (
                        <span
                          key={item.product_id}
                          className={`badge ${
                            item.quantity === 0
                              ? 'badge-danger'
                              : item.quantity <= item.minimum_stock_level
                              ? 'badge-warning'
                              : 'badge-neutral'
                          }`}
                        >
                          {item.slot_code || '•'} {item.product_name}: {item.quantity}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Quick Status Controls */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid #f1f5f9' }}>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Activity size={14} /> {isEvaluator ? 'Read-only status view' : 'Simulated status control'}
                  </span>
                  {!isEvaluator && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={m.status === 'Active'}
                        onClick={() => handleQuickStatus(m, 'Active')}
                      >
                        Set Active
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={m.status === 'Maintenance'}
                        onClick={() => handleQuickStatus(m, 'Maintenance')}
                      >
                        <Wrench size={13} /> Maintenance
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={m.status === 'Inactive'}
                        onClick={() => handleQuickStatus(m, 'Inactive')}
                      >
                        Set Inactive
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
