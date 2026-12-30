import { useEffect, useState } from 'react';
import { Check, Copy, Loader2, Printer, RotateCcw, X } from 'lucide-react';
import api, { getApiErrorMessage } from '../api/client';
import { formatDateTime, formatINR } from '../utils/format';
import Badge from './Badge';
import { useAuth } from '../context/AuthContext';

export default function ReceiptModal({ transactionId, onClose, onReversed }) {
  const { user } = useAuth();
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [reversing, setReversing] = useState(false);
  const [reverseMessage, setReverseMessage] = useState('');

  useEffect(() => {
    if (!transactionId) return;
    let active = true;
    setLoading(true);
    setError('');
    setReverseMessage('');

    api
      .get(`/api/transactions/${transactionId}/receipt`)
      .then(({ data }) => {
        if (active) setReceipt(data);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Could not load transaction receipt.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [transactionId]);

  if (!transactionId) return null;

  const canReverse = user?.systemUser === true && receipt?.status === 'COMPLETED';

  async function handleCopy() {
    if (!receipt) return;
    const summary = [
      'LedgerPay INR Receipt',
      `Transaction ID: ${receipt.transactionId}`,
      `From Account: ${receipt.fromAccount}`,
      `To Account: ${receipt.toAccount}`,
      `Amount: ${formatINR(receipt.amount)} (${receipt.currency})`,
      `Status: ${receipt.status}`,
      `Date: ${formatDateTime(receipt.createdAt)}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Unable to copy receipt to clipboard.');
    }
  }

  async function handleReverse() {
    if (!receipt) return;
    setReversing(true);
    setError('');
    setReverseMessage('');
    try {
      await api.post(`/api/transactions/${receipt.transactionId}/reverse`);
      setReceipt((prev) => ({ ...prev, status: 'REVERSED' }));
      setReverseMessage('Transaction reversed successfully with opposite ledger entries.');
      if (onReversed) onReversed();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to reverse transaction.'));
    } finally {
      setReversing(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-title"
    >
      <div className="printable-receipt w-full max-w-lg bg-white border border-slate-200 shadow-xl rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-900 text-white">
          <div>
            <h2 id="receipt-title" className="text-base font-semibold">
              Transaction Receipt
            </h2>
            <p className="text-xs text-slate-400">Read-only INR settlement record</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="no-print p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
            aria-label="Close receipt"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-slate-500 gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading receipt...
            </div>
          ) : error && !receipt ? (
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700">
              {error}
            </div>
          ) : receipt ? (
            <div className="space-y-5">
              <div className="text-center py-3 border-b border-dashed border-slate-200">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Amount ({receipt.currency || 'INR'})
                </p>
                <p className="text-3xl font-bold text-slate-900 mt-1 tabular-nums">
                  {formatINR(receipt.amount)}
                </p>
                <div className="mt-2.5">
                  <Badge value={receipt.status} />
                </div>
              </div>

              <dl className="space-y-3 text-sm">
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500 shrink-0">Transaction ID</dt>
                  <dd className="font-mono text-xs text-slate-900 break-all text-right">
                    {receipt.transactionId}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500 shrink-0">From Account</dt>
                  <dd className="font-mono text-xs text-slate-900 break-all text-right">
                    {receipt.fromAccount}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-slate-500 shrink-0">To Account</dt>
                  <dd className="font-mono text-xs text-slate-900 break-all text-right">
                    {receipt.toAccount}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Currency</dt>
                  <dd className="font-medium text-slate-900">{receipt.currency || 'INR'}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Created At</dt>
                  <dd className="text-slate-900 tabular-nums">
                    {formatDateTime(receipt.createdAt)}
                  </dd>
                </div>
              </dl>

              {reverseMessage && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-sm text-emerald-700">
                  {reverseMessage}
                </div>
              )}

              {error && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-700">
                  {error}
                </div>
              )}

              <div className="no-print flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-slate-200 text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-slate-200 text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-4 w-4" />
                    Print
                  </button>
                </div>

                {canReverse && (
                  <button
                    type="button"
                    onClick={handleReverse}
                    disabled={reversing}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-60"
                  >
                    {reversing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                    {reversing ? 'Reversing...' : 'Reverse Transaction'}
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
