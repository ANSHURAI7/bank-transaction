const STYLES = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CREDIT: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  FROZEN: 'bg-amber-50 text-amber-700 border-amber-200',
  FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
  REVERSED: 'bg-rose-50 text-rose-700 border-rose-200',
  DEBIT: 'bg-rose-50 text-rose-700 border-rose-200',
  CLOSED: 'bg-slate-100 text-slate-600 border-slate-200',
  INTERNAL: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function Badge({ value, className = '' }) {
  const key = String(value || '').toUpperCase();
  const style = STYLES[key] || 'bg-slate-100 text-slate-600 border-slate-200';

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border tracking-wide ${style} ${className}`}
    >
      {key || 'UNKNOWN'}
    </span>
  );
}
