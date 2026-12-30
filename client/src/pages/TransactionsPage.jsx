import { useEffect, useMemo, useState } from 'react';
import { ShoppingCart, Search, CheckCircle2, RotateCcw } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../hooks/useAuth';
import StatusBadge from '../components/StatusBadge';
import ProductThumbnail from '../components/ProductThumbnail';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import { formatCurrency, formatDateTime } from '../utils/formatters';

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `txn-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function TransactionsPage() {
  const { showToast } = useToast();
  const { isEvaluator } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [machines, setMachines] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [machineFilter, setMachineFilter] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Purchase Simulator Form
  const [selectedMachineId, setSelectedMachineId] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [simulateOutcome, setSimulateOutcome] = useState('Completed');
  const [idempotencyKey, setIdempotencyKey] = useState(() => makeIdempotencyKey());
  const [simError, setSimError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchReferenceData = async () => {
    try {
      const [machRes, invRes] = await Promise.all([api.get('/machines'), api.get('/inventory')]);
      setMachines(machRes.data.machines);
      setInventory(invRes.data.inventory);

      if (!selectedMachineId && machRes.data.machines.length > 0) {
        const firstActive = machRes.data.machines.find((m) => m.status === 'Active') || machRes.data.machines[0];
        setSelectedMachineId(String(firstActive.id));
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load machine/product options.'), 'error');
    }
  };

  const fetchTransactions = async () => {
    setLoading(true);
    try {
      const res = await api.get('/transactions', {
        params: {
          search,
          machine_id: machineFilter,
          payment_method: paymentFilter,
          status: statusFilter,
          start_date: startDate,
          end_date: endDate,
        },
      });
      setTransactions(res.data.transactions);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to fetch transactions.'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReferenceData();
  }, []);

  useEffect(() => {
    const timer = setTimeout(fetchTransactions, 200);
    return () => clearTimeout(timer);
  }, [search, machineFilter, paymentFilter, statusFilter, startDate, endDate]);

  const machineProducts = useMemo(() => {
    if (!selectedMachineId) return [];
    return inventory.filter((item) => String(item.machine_id) === String(selectedMachineId));
  }, [inventory, selectedMachineId]);

  useEffect(() => {
    if (machineProducts.length > 0) {
      const stillValid = machineProducts.some((p) => String(p.product_id) === String(selectedProductId));
      if (!stillValid) {
        setSelectedProductId(String(machineProducts[0].product_id));
      }
    } else {
      setSelectedProductId('');
    }
  }, [machineProducts, selectedMachineId]);

  const selectedMachine = machines.find((m) => String(m.id) === String(selectedMachineId));
  const selectedSlot = machineProducts.find((p) => String(p.product_id) === String(selectedProductId));
  const unitPrice = selectedSlot ? Number(selectedSlot.price) : 0;
  const totalAmount = Number((unitPrice * Math.max(0, Number(quantity) || 0)).toFixed(2));

  const handleSimulatePurchase = async (e) => {
    e.preventDefault();
    setSimError('');

    if (!selectedMachineId || !selectedProductId) {
      setSimError('Please select a vending machine and a stocked product.');
      return;
    }
    if (Number(quantity) <= 0) {
      setSimError('Quantity must be at least 1.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post('/transactions', {
        machine_id: Number(selectedMachineId),
        product_id: Number(selectedProductId),
        quantity: Number(quantity),
        payment_method: paymentMethod,
        simulate_outcome: simulateOutcome,
        idempotency_key: idempotencyKey,
      });

      showToast(res.data.message, res.data.transaction.status === 'Completed' ? 'success' : 'warning');
      setQuantity(1);
      setIdempotencyKey(makeIdempotencyKey());
      await Promise.all([fetchTransactions(), fetchReferenceData()]);
    } catch (err) {
      setSimError(getErrorMessage(err, 'Transaction failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelTransaction = async (txn) => {
    if (!window.confirm(`Cancel transaction ${txn.transaction_code} and restore ${txn.quantity} unit(s) to stock?`)) {
      return;
    }
    try {
      const res = await api.patch(`/transactions/${txn.id}/cancel`);
      showToast(res.data.message);
      await Promise.all([fetchTransactions(), fetchReferenceData()]);
    } catch (err) {
      showToast(getErrorMessage(err, 'Unable to cancel transaction.'), 'error');
    }
  };

  return (
    <div>
      <div className="page-header-row">
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700 }}>Transaction Management</h2>
          <p className="page-subtitle">
            Simulate vending machine purchases (Cash / Mobile Banking) and track transaction history.
          </p>
        </div>
      </div>

      {/* Purchase Simulator Card */}
      <div className="card" style={{ marginBottom: 22 }}>
        <div className="card-header">
          <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShoppingCart size={18} color="var(--blue-600)" />
            Simulate Vending Machine Purchase
          </h3>
          <span className="badge badge-info">
            {isEvaluator ? 'Read-Only Demo Mode' : 'Simulated Payment Mode'}
          </span>
        </div>

        {isEvaluator ? (
          <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            Simulating new transactions is disabled for the Evaluator account. You can inspect, search, and filter all transaction records below.
          </p>
        ) : (
          <>
            {simError && <div className="form-error">{simError}</div>}

            <form onSubmit={handleSimulatePurchase}>
          <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
            <div className="form-group">
              <label className="form-label">1. Select Machine *</label>
              <select
                className="select"
                value={selectedMachineId}
                onChange={(e) => {
                  setSelectedMachineId(e.target.value);
                  setIdempotencyKey(makeIdempotencyKey());
                }}
              >
                {machines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.machine_code} — {m.name} ({m.status})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">2. Select Product *</label>
              <select
                className="select"
                value={selectedProductId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  setIdempotencyKey(makeIdempotencyKey());
                }}
                disabled={machineProducts.length === 0}
              >
                {machineProducts.length === 0 ? (
                  <option value="">No products stocked in this machine</option>
                ) : (
                  machineProducts.map((p) => (
                    <option key={p.product_id} value={p.product_id}>
                      [{p.slot_code || '—'}] {p.product_name} — {formatCurrency(p.price)} ({p.quantity} left)
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">3. Quantity *</label>
              <input
                type="number"
                min="1"
                className="input"
                value={quantity}
                onChange={(e) => {
                  setQuantity(e.target.value);
                  setIdempotencyKey(makeIdempotencyKey());
                }}
              />
            </div>

            <div className="form-group">
              <label className="form-label">4. Payment Method *</label>
              <select
                className="select"
                value={paymentMethod}
                onChange={(e) => {
                  setPaymentMethod(e.target.value);
                  setIdempotencyKey(makeIdempotencyKey());
                }}
              >
                <option value="Cash">Cash</option>
                <option value="Mobile Banking">Mobile Banking</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">5. Outcome Simulation</label>
              <select
                className="select"
                value={simulateOutcome}
                onChange={(e) => {
                  setSimulateOutcome(e.target.value);
                  setIdempotencyKey(makeIdempotencyKey());
                }}
              >
                <option value="Completed">Success (Dispense & Deduct)</option>
                <option value="Failed">Simulate Payment Failed</option>
                <option value="Cancelled">Simulate Cancelled</option>
              </select>
            </div>
          </div>

          <div
            style={{
              marginTop: 8,
              padding: '14px 18px',
              backgroundColor: '#f8fafc',
              borderRadius: 10,
              border: '1px solid var(--border-color)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap', fontSize: '0.88rem' }}>
              {selectedSlot && (
                <ProductThumbnail src={selectedSlot.image_url} alt={selectedSlot.product_name} size={42} />
              )}
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Machine Status: </span>
                {selectedMachine && <StatusBadge status={selectedMachine.status} />}
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Available Stock: </span>
                <strong>{selectedSlot ? selectedSlot.quantity : 0} units</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Unit Price: </span>
                <strong>{formatCurrency(unitPrice)}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Total Price: </span>
                <strong style={{ fontSize: '1.1rem', color: 'var(--blue-600)' }}>
                  {formatCurrency(totalAmount)}
                </strong>
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              <CheckCircle2 size={17} />
              {submitting ? 'Processing...' : 'Confirm Transaction'}
            </button>
          </div>
        </form>
          </>
        )}
      </div>

      {/* Transaction History */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Transaction History</h3>
          <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Showing {transactions.length} record(s)
          </span>
        </div>

        <div className="toolbar">
          <div className="search-box">
            <Search size={16} />
            <input
              type="text"
              className="search-input"
              placeholder="Search by transaction ID, machine, or product..."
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
          <select
            className="select filter-select"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
          >
            <option value="">All Payments</option>
            <option value="Cash">Cash</option>
            <option value="Mobile Banking">Mobile Banking</option>
          </select>
          <select
            className="select filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Statuses</option>
            <option value="Completed">Completed</option>
            <option value="Failed">Failed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <input
            type="date"
            className="input"
            style={{ width: 'auto' }}
            title="Start Date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <input
            type="date"
            className="input"
            style={{ width: 'auto' }}
            title="End Date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>

        {loading ? (
          <LoadingState message="Loading transactions..." />
        ) : transactions.length === 0 ? (
          <EmptyState title="No transactions found" description="Try adjusting your date range or filters." />
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Transaction ID</th>
                  <th>Machine</th>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Unit Price</th>
                  <th>Total Amount</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th>Date & Time</th>
                  {!isEvaluator && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id}>
                    <td><span className="code-pill">{t.transaction_code}</span></td>
                    <td>
                      <strong>{t.machine_code}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t.machine_name}</div>
                    </td>
                    <td>
                      <strong>{t.product_name}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{t.product_code}</div>
                    </td>
                    <td>{t.quantity}</td>
                    <td>{formatCurrency(t.unit_price)}</td>
                    <td><strong>{formatCurrency(t.total_amount)}</strong></td>
                    <td><StatusBadge status={t.payment_method} /></td>
                    <td>
                      <StatusBadge status={t.status} />
                      {t.failure_reason && (
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 3 }}>
                          {t.failure_reason}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {formatDateTime(t.created_at)}
                    </td>
                    {!isEvaluator && (
                      <td>
                        {t.status === 'Completed' ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            title="Cancel & Restore Stock"
                            onClick={() => handleCancelTransaction(t)}
                          >
                            <RotateCcw size={13} /> Cancel
                          </button>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>—</span>
                        )}
                      </td>
                    )}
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
