const STATUS_MAP = {
  Active: 'badge-success',
  Completed: 'badge-success',
  Healthy: 'badge-success',
  Operational: 'badge-success',
  'Stock In': 'badge-success',
  Maintenance: 'badge-warning',
  'Under Maintenance': 'badge-warning',
  'Needs Refill': 'badge-warning',
  'Low Stock': 'badge-warning',
  Adjustment: 'badge-info',
  'Mobile Banking': 'badge-info',
  Cash: 'badge-teal',
  Sale: 'badge-teal',
  Inactive: 'badge-neutral',
  'Offline / Powered Down': 'badge-neutral',
  Cancelled: 'badge-neutral',
  Failed: 'badge-danger',
  'Out of Stock': 'badge-danger',
  'Stock Out': 'badge-danger',
};

export default function StatusBadge({ status }) {
  const cls = STATUS_MAP[status] || 'badge-neutral';
  return <span className={`badge ${cls}`}>{status}</span>;
}
