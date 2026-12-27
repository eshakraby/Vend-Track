import { Inbox } from 'lucide-react';

export default function EmptyState({ title = 'No records found', description = 'Try adjusting your filters or adding a new record.' }) {
  return (
    <div className="state-box">
      <Inbox size={36} style={{ margin: '0 auto', opacity: 0.45 }} />
      <h3>{title}</h3>
      <p style={{ fontSize: '0.875rem' }}>{description}</p>
    </div>
  );
}
